import type { Answer, GivenByPulse as State } from '../src/contract/state.ts';

type Signal = State['signals'][number];
type SignalName = Pick<Signal, 'source' | 'type' | 'subject'>;

const GB = 1024 ** 3;
const MB = 1024 ** 2;

/** Monday 28 December 2026, 19:42:10 in Brussels. */
export const NOW = new Date('2026-12-28T18:42:10Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

type Told = { name: string; memory?: number; limit?: number; status?: string; restarts?: number };
const container = ({ name, memory, limit, status = 'running', restarts = 0 }: Told) => ({
  name,
  status,
  restarts,
  ...(memory !== undefined && { memory: memory * MB, cpuSeconds: 812.4 }),
  ...(limit !== undefined && { memoryLimit: limit * MB }),
});

type Version = { deployNumber: number; commit: string };
type Listed = { name: string; live: Version | null; wanted?: Version | null; hold?: string };
const project = ({ name, live, wanted = live, hold }: Listed) => ({
  name,
  address: name === 'argus-trial' ? 'trial.vyoh.gg' : `${name}.vyoh.gg`,
  live,
  wanted,
  hold: hold ? { since: hold } : null,
});

const nameOf = (server: string, type: string, subject: string): SignalName => ({
  source: `deployer.${server}`,
  type: `gg.vyoh.${type}`,
  subject,
});

function signal(
  server: string,
  type: string,
  subject: string,
  at: string,
  data: Record<string, unknown> = {},
  more: Partial<Signal> & { text?: string; nextBefore?: string } = {},
): Signal {
  const { text = null, nextBefore = null, ...rest } = more;
  const isBad = text !== null;
  return {
    ...nameOf(server, type, subject),
    server,
    project: ['deploy', 'container'].includes(type) ? (subject.split('/')[0] ?? null) : null,
    state: isBad ? 'failed' : 'fine',
    why: null,
    since: at,
    lastOkAt: isBad ? ago(3 * D) : at,
    fact: {
      id: `${subject}/${at}`,
      time: at,
      receivedAt: at,
      outcome: isBad ? 'failed' : 'ok',
      nextBefore,
      text,
      data,
    },
    ...rest,
  };
}

const V = {
  hello: { deployNumber: 22, commit: '4f1c2aa91d0e5b7738cd21ab4410ffb2a6390c11' },
  pulse: { deployNumber: 9, commit: 'e98ae0813c4b66d2f7715e0a9cd04b1f63a2de70' },
  trial: { deployNumber: 6, commit: '6d97f6b0a8e1c4537de0915bb2c6f7a4183d9e25' },
  broken: { deployNumber: 7, commit: '778fbed2c90b1f64a7d35e08b1c2496ea05d7f13' },
  console: { deployNumber: 3, commit: 'b27e410f5a8c93d1604be7f2c8d5091a3e76bb42' },
  artifacts: { deployNumber: 2, commit: '91c0d7ea42b8f5036d1e9a77c4b2085fe613ad08' },
};

const onVyoh: Told[] = [
  { name: 'hello/app', memory: 71, limit: 256 },
  { name: 'hello/database', memory: 38, limit: 256 },
];
const alsoOnVyoh: Told[] = [
  { name: 'ddragon/web', memory: 12 },
  { name: 'engram-prod/api', memory: 214, limit: 1024 },
  { name: 'engram-prod/postgres', memory: 96 },
  { name: 'notify/app', memory: 44, limit: 128 },
  { name: 'platform_deployer/backups', memory: 58, limit: 512 },
  { name: 'platform_deployer/deployer', memory: 91, limit: 512 },
  { name: 'vyoh/api', memory: 312, limit: 1024 },
  { name: 'vyoh/postgres', memory: 188 },
  { name: 'vyoh/redis', memory: 9 },
  { name: 'vyoh/web', memory: 27 },
];
const alsoOnArgus: Told[] = [
  { name: 'platform_deployer/backups', memory: 55, limit: 512 },
  { name: 'platform_deployer/deployer', memory: 84, limit: 512 },
];

const reportOf = (
  server: string,
  at: string,
  data: {
    projects: Listed[];
    containers: Told[];
    free: number;
    disk: number;
    available: number;
    memory: number;
  },
  more: Parameters<typeof signal>[5] = {},
) =>
  signal(
    server,
    'server',
    server,
    at,
    {
      projects: data.projects.map(project),
      containers: data.containers.map(container),
      databases: [],
      disk: { free: data.free * GB, total: data.disk * GB },
      memory: { available: data.available * GB, total: data.memory * GB },
    },
    {
      nextBefore: new Date(Date.parse(at) + 5 * M).toISOString(),
      since: ago(9 * D),
      lastOkAt: at,
      ...more,
    },
  );

const deploy = (server: string, name: string, version: Version, at: string, text?: string) =>
  signal(
    server,
    'deploy',
    name,
    at,
    { ...version, result: text ? 'failed' : 'live' },
    text ? { text } : {},
  );

const missed = (
  kind: string,
  subject: string | null,
  server: string,
  from: number,
  until: number,
  parts: SignalName[],
) => ({
  id: `missed-${from}`,
  kind,
  subject,
  server,
  since: ago(from),
  openedAt: ago(from - M),
  closedAt: ago(until),
  parts,
});

const vyoh = { free: 371.4, disk: 503.1, available: 9.2, memory: 15.6 };
const argus = { free: 63.8, disk: 74.8, available: 5.9, memory: 7.6 };

export const goodDay: State = {
  lastRoundAt: ago(8 * S),
  problems: [],
  missed: [],
  signals: [
    reportOf('vyoh', ago(24 * S), {
      ...vyoh,
      projects: [{ name: 'hello', live: V.hello }],
      containers: [...alsoOnVyoh, ...onVyoh],
    }),
    deploy('vyoh', 'hello', V.hello, ago(9 * H)),
    signal('vyoh', 'way-out', 'Discord', ago(5 * H)),
    signal('vyoh', 'way-out', 'healthchecks.io', ago(5 * H)),
    reportOf('vyoh-argus', ago(41 * S), {
      ...argus,
      projects: [
        { name: 'argus-trial', live: V.trial },
        { name: 'console', live: V.console },
        { name: 'pulse', live: V.pulse },
      ],
      containers: [
        { name: 'argus-trial/app', memory: 63, limit: 256 },
        { name: 'argus-trial/database', memory: 31, limit: 256 },
        { name: 'console/app', memory: 66, limit: 256 },
        { name: 'pulse/app', memory: 88, limit: 256 },
        { name: 'pulse/database', memory: 47, limit: 256 },
        ...alsoOnArgus,
      ],
    }),
    deploy('vyoh-argus', 'argus-trial', V.trial, ago(3 * H)),
    deploy('vyoh-argus', 'console', V.console, ago(26 * M)),
    deploy('vyoh-argus', 'pulse', V.pulse, ago(2 * H)),
  ],
};

const silent = ago(71 * M);
const lost: Partial<Signal> = { state: 'unknown', why: 'server-silent', since: silent };
const stops = 'it restarted 4 times in an hour, and stopped with exit code 137, out of memory';

export const badDay: State = {
  lastRoundAt: ago(8 * S),
  problems: [
    {
      id: 'p1',
      kind: 'failed',
      subject: 'argus-trial',
      server: 'vyoh-argus',
      since: ago(4 * H + 6 * M),
      openedAt: ago(4 * H + 6 * M),
      parts: [nameOf('vyoh-argus', 'deploy', 'argus-trial')],
      message: 'sent',
    },
    {
      id: 'p2',
      kind: 'server-silent',
      subject: 'vyoh',
      server: 'vyoh',
      since: silent,
      openedAt: ago(66 * M),
      parts: [nameOf('vyoh', 'server', 'vyoh')],
      message: 'sent',
    },
    {
      id: 'p3',
      kind: 'certificate-runs-out',
      subject: 'argus.vyoh.gg',
      server: 'vyoh-argus',
      since: ago(38 * M),
      openedAt: ago(38 * M),
      parts: [],
      message: 'none',
    },
    {
      id: 'p4',
      kind: 'failed',
      subject: 'artifacts/app',
      server: 'vyoh-argus',
      since: ago(3 * M),
      openedAt: ago(2 * M),
      parts: [nameOf('vyoh-argus', 'container', 'artifacts/app')],
      message: 'waiting',
    },
  ],
  missed: [
    missed('failed', 'pulse/app', 'vyoh-argus', 2 * D + 5 * H, 2 * D + 5 * H - 2 * M, [
      nameOf('vyoh-argus', 'container', 'pulse/app'),
    ]),
    missed('cut-off', null, 'vyoh-argus', 5 * D + 2 * H, 5 * D + 2 * H - 6 * M, []),
  ],
  signals: [
    reportOf(
      'vyoh',
      silent,
      {
        ...vyoh,
        projects: [{ name: 'hello', live: V.hello }],
        containers: [...alsoOnVyoh, ...onVyoh],
      },
      { state: 'late', since: ago(66 * M) },
    ),
    { ...deploy('vyoh', 'hello', V.hello, ago(9 * H)), ...lost },
    { ...signal('vyoh', 'way-out', 'Discord', ago(5 * H)), ...lost },
    { ...signal('vyoh', 'way-out', 'healthchecks.io', ago(5 * H)), ...lost },
    reportOf('vyoh-argus', ago(41 * S), {
      ...argus,
      available: 4.8,
      projects: [
        { name: 'argus-trial', live: V.trial, wanted: V.broken },
        { name: 'artifacts', live: V.artifacts },
        { name: 'console', live: V.console },
        { name: 'pulse', live: V.pulse, hold: ago(26 * H) },
      ],
      containers: [
        { name: 'argus-trial/app', memory: 63, limit: 256 },
        { name: 'argus-trial/database', memory: 31, limit: 256 },
        { name: 'artifacts/app', limit: 256, status: 'restarting', restarts: 4 },
        { name: 'artifacts/database', memory: 52, limit: 256 },
        { name: 'console/app', memory: 66, limit: 256 },
        { name: 'pulse/app', memory: 88, limit: 256 },
        { name: 'pulse/database', memory: 47, limit: 256 },
        ...alsoOnArgus,
      ],
    }),
    deploy(
      'vyoh-argus',
      'argus-trial',
      V.broken,
      ago(4 * H + 6 * M),
      'it went live, and then stopped with exit code 1 in its first minute',
    ),
    deploy('vyoh-argus', 'artifacts', V.artifacts, ago(20 * H)),
    signal('vyoh-argus', 'container', 'artifacts/app', ago(3 * M), {}, { text: stops }),
    deploy('vyoh-argus', 'console', V.console, ago(2 * D)),
    deploy('vyoh-argus', 'pulse', V.pulse, ago(26 * H)),
    signal('vyoh-argus', 'container', 'pulse/app', ago(2 * D + 5 * H - 2 * M)),
  ],
};

const answer = (state: State | null, more: Partial<Answer> = {}): Answer => ({
  now: NOW.toISOString(),
  trouble: null,
  answeredAt: state && ago(3 * S),
  state,
  ...more,
});

/** The same answer, but given that long ago. */
const earlier = (state: State, ms: number): State =>
  JSON.parse(JSON.stringify(state), (_key, value) =>
    typeof value === 'string' && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)
      ? new Date(Date.parse(value) - ms).toISOString()
      : value,
  );

/** Long names, five containers, and a report that lacks what the page would like to have. */
const strange: State = {
  lastRoundAt: ago(12 * S),
  problems: [
    {
      id: 's1',
      kind: 'something-new',
      subject: null,
      server: null,
      since: ago(40 * D),
      openedAt: ago(40 * D),
      parts: [
        {
          source: 'engram',
          type: 'gg.vyoh.job',
          subject: 'history-backfill-of-everything-that-was-ever-watched',
        },
      ],
      message: 'postponed',
    },
  ],
  missed: badDay.missed,
  signals: [
    signal('vyoh', 'server', 'vyoh', ago(30 * S), {
      projects: [
        {
          name: 'a-project-with-a-very-long-name-indeed',
          address: 'a-project-with-a-very-long-name-indeed.vyoh.gg',
          live: null,
          wanted: V.hello,
          hold: null,
        },
        { name: 'vyoh-gg', address: 'vyoh.gg', live: { deployNumber: 1204, commit: 'abc' } },
        { name: 'bare' },
      ],
      containers: [
        ...['api', 'web', 'worker-for-matches', 'redis', 'database'].map((name) =>
          container({ name: `vyoh-gg/${name}`, memory: 1100, limit: 2048 }),
        ),
        container({ name: 'vyoh-gg/migrate', status: 'exited' }),
        { name: 'docker/a_container_that_someone_started_by_hand_and_forgot' },
      ],
    }),
    {
      ...signal(
        'engram',
        'job',
        'history-backfill-of-everything-that-was-ever-watched',
        ago(40 * D),
        {},
        { text: 'x'.repeat(300) },
      ),
      source: 'engram',
      server: null,
    },
  ],
};

/** Fine until a sender that pulse has not heard yet. */
const notHeard: State = {
  ...goodDay,
  signals: [
    ...goodDay.signals,
    {
      source: 'backups.vyoh',
      type: 'gg.vyoh.backups',
      subject: null,
      server: 'vyoh',
      project: null,
      state: 'unknown',
      why: 'never-heard',
      since: ago(H),
      lastOkAt: null,
      fact: null,
    },
  ],
};

/** Late, while the report of its server is a bit old, so pulse waits with a problem. */
const unsettled: State = {
  ...goodDay,
  signals: notHeard.signals.map((one) =>
    one.source === 'backups.vyoh' ? { ...one, state: 'late' } : one,
  ),
};

const away = { trouble: 'no-answer', answeredAt: ago(14 * M) } as const;

/** What the console answers its page, by the day that it is. */
export const DAYS = {
  good: answer(goodDay),
  bad: answer(badDay),
  notHeard: answer(notHeard),
  unsettled: answer(unsettled),
  away: answer(earlier(badDay, 14 * M), away),
  stopped: answer(earlier(goodDay, 23 * M)),
  never: answer(null, { trouble: 'no-answer' }),
  strange: answer(strange),
};
