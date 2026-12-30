import type { z } from 'zod/mini';
import type {
  containerSchema,
  NowAnswer,
  Numbers,
  Period,
  Run,
  RunsAnswer,
} from '../src/contract/numbers.ts';
import { DAYS, NOW } from './samples.ts';

const GB = 1024 ** 3;
const MB = 1024 ** 2;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const STEPS: Record<Period, { step: number; count: number }> = {
  day: { step: HOUR / 6, count: 144 },
  week: { step: HOUR, count: 168 },
  month: { step: 2 * HOUR, count: 360 },
};

/** The same number for the same moment, every time. From 0 to 1. */
function noise(seed: number, at: number): number {
  let x = Math.imul(at + 1, 374_761_393) ^ Math.imul(seed + 7, 668_265_263);
  x = Math.imul(x ^ (x >>> 13), 1_274_126_177);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
}

export type Told = {
  /** Since how long ago anything is measured. 90 days when it is left out. */
  since?: number;
  /** Nothing of this server came in for so long. */
  silent?: { server: string; ms: number };
  trouble?: Numbers['trouble'];
  /** Without the last ones, as right after a start. */
  isEmpty?: boolean;
};

const answeredAt = (told: Told) =>
  told.isEmpty ? null : new Date(NOW.getTime() - (told.trouble ? 14 * 60_000 : 3000)).toISOString();

function listsOf(period: Period, { since = 90 * DAY, silent }: Told) {
  const { step, count } = STEPS[period];
  const from = Math.floor(NOW.getTime() / step) * step - count * step;
  const first = NOW.getTime() - since;
  const sinceOf = new Date(Math.max(first, NOW.getTime() - 30 * DAY)).toISOString();
  const list = (server: string, seed: number, of: (daysAgo: number, wave: number) => number) =>
    Array.from({ length: count }, (_, at) => {
      const time = from + at * step;
      const isSilent = silent?.server === server && time + step > NOW.getTime() - silent.ms;
      if (time + step <= first || isSilent) return null;
      const hour = ((time / HOUR + 1) % 24) - 21;
      return of(
        (NOW.getTime() - time) / DAY,
        noise(seed, time / step) + Math.exp(-(hour ** 2) / 8),
      );
    });
  return { from: new Date(from).toISOString(), stepSeconds: step / 1000, since: sinceOf, list };
}
const above = (list: (number | null)[], by: number, most: number) =>
  list.map((one, at) => (one === null ? null : Math.min(most, one * (1 + by * noise(at, 3)))));

/** What the console answers its page about a day of `samples.ts`. */
export function numbersOf(period: Period, told: Told = {}, growth = 0.16): Numbers {
  const { list, since, ...steps } = listsOf(period, told);
  const month = listsOf('month', told);
  const disk = (server: string, all: typeof list) =>
    all(server, 1, (ago) => (server === 'vyoh' ? 131.7 - ago * 0.4 : 11 - ago * growth) * GB);
  const servers = [
    { name: 'vyoh', memory: 15.6 * GB, size: 503.1 * GB, much: 1 },
    { name: 'vyoh-argus', memory: 7.6 * GB, size: 74.8 * GB, much: 0.3 },
  ];
  const { state } = DAYS.bad;
  const projects = ['hello', 'artifacts', 'argus-trial', 'console', 'pulse'].map((name, seed) => {
    const server = name === 'hello' ? 'vyoh' : 'vyoh-argus';
    const memory = list(server, seed, (_, wave) => (70 + seed * 20 + wave * 14) * MB);
    const processor = list(server, seed + 9, (_, wave) => 0.01 + wave * 0.02);
    return {
      name,
      server,
      since,
      memoryUsedBytes: memory,
      memoryUsedBytesHighest: above(memory, 0.3, 512 * MB),
      processor,
      processorHighest: above(processor, 4, 1),
    };
  });
  const sites = (DAYS.bad.sites?.sites ?? []).map(({ address, outages }, seed) => {
    const usual = address === 'files.vyoh.gg' ? 1100 : 20 + noise(seed, 1) * 120;
    const times = list('vyoh-argus', seed + 20, (_, wave) => usual * (0.9 + wave * 0.2));
    const start = Date.parse(steps.from);
    return {
      address: address ?? '',
      since,
      answerMs: times.map((one, at) => {
        const [begin, end] = [
          start + at * STEPS[period].step,
          start + (at + 1) * STEPS[period].step,
        ];
        const isDown = outages.some(
          ({ from, until }) => Date.parse(from) <= begin && (!until || Date.parse(until) >= end),
        );
        return isDown ? null : one;
      }),
    };
  });
  const isThere = !told.isEmpty && state !== null;
  return {
    trouble: told.trouble ?? null,
    answeredAt: answeredAt(told),
    period,
    graphs: isThere
      ? {
          ...steps,
          servers: servers.map(({ name, memory, size, much }, seed) => {
            const processor = list(name, seed + 30, (_, wave) => 0.03 + wave * 0.14 * much);
            const used = list(name, seed + 40, (_, wave) => (0.3 + wave * 0.05) * memory);
            const received = list(name, seed + 50, (_, wave) => wave * 1.9 * much * MB);
            const sent = list(name, seed + 60, (_, wave) => wave * 4.1 * much * MB);
            return {
              name,
              since,
              memoryBytes: memory,
              diskBytes: size,
              processor,
              processorHighest: above(processor, 3, 1),
              memoryUsedBytes: used,
              memoryUsedBytesHighest: above(used, 0.2, memory),
              diskUsedBytes: disk(name, list),
              receivedBytesPerSecond: received,
              receivedBytesPerSecondHighest: above(received, 2, 90 * MB),
              sentBytesPerSecond: sent,
              sentBytesPerSecondHighest: above(sent, 2, 90 * MB),
            };
          }),
          projects,
          sites,
        }
      : null,
    disks: isThere
      ? {
          from: month.from,
          stepSeconds: month.stepSeconds,
          servers: servers.map(({ name }) => ({
            name,
            since: month.since,
            diskUsedBytes: disk(name, month.list),
          })),
        }
      : null,
  };
}

export function nowOf(told: Told = {}): NowAnswer {
  const isSilent = (server: string) => told.silent?.server === server;
  const { graphs } = numbersOf('day');
  return {
    trouble: told.trouble ?? null,
    answeredAt: answeredAt(told),
    latest: told.isEmpty
      ? null
      : {
          servers: ['vyoh', 'vyoh-argus'].map((name) => ({
            name,
            processor: isSilent(name) ? null : 0.062,
            receivedBytesPerSecond: isSilent(name) ? null : 1.4 * MB,
            sentBytesPerSecond: isSilent(name) ? null : 38 * 1024,
          })),
          projects: (graphs?.projects ?? []).map(({ name, server }) => ({
            name,
            server,
            processor: isSilent(server) ? null : 0.021,
          })),
          sites: (graphs?.sites ?? []).map(({ address, answerMs }) => ({
            address,
            answerMs: answerMs.at(-1) ?? null,
          })),
        },
  };
}

export function runsOf(told: Told = {}): RunsAnswer {
  const run = (more: Partial<Run> & Pick<Run, 'type' | 'subject'>, ago: number): Run => ({
    source: `deployer.${more.server}`,
    server: null,
    time: new Date(NOW.getTime() - ago).toISOString(),
    outcome: 'ok',
    text: null,
    deployNumber: null,
    databases: null,
    ...more,
  });
  const deploys = [
    { subject: 'hello', server: 'vyoh', ago: 9 * HOUR, deployNumber: 22 },
    { subject: 'pulse', server: 'vyoh-argus', ago: 2 * HOUR, deployNumber: 9 },
    {
      subject: 'argus-trial',
      server: 'vyoh-argus',
      ago: 4.1 * HOUR,
      deployNumber: 7,
      failed: true,
    },
    { subject: 'argus-trial', server: 'vyoh-argus', ago: 5 * DAY, deployNumber: 6 },
  ].map(({ ago, failed, ...one }) =>
    run({ type: 'gg.vyoh.deploy', outcome: failed ? 'failed' : 'ok', ...one }, ago),
  );
  // 3:31 in Brussels. On vyoh one night is missing, and argus is there since nine nights.
  const nights = Array.from({ length: 20 }, (_, night) => night).flatMap((night) =>
    ['vyoh', 'vyoh-argus']
      .filter((server) => (server === 'vyoh' ? night !== 4 : night < 9))
      .map((server) =>
        run(
          {
            source: `backups.${server}`,
            type: 'gg.vyoh.backups',
            subject: server,
            server,
            databases: [{ name: 'hello', bytes: 1_900_000 - night * 40_000, tested: true }],
          },
          16.185 * HOUR + night * DAY,
        ),
      ),
  );
  // One of each shape: a bot that failed twice, and a restart that waits.
  const jobs = Array.from({ length: 28 }, (_, night) => night).flatMap((night) => [
    run(
      {
        source: 'update-bot',
        type: 'gg.vyoh.update-bot',
        subject: 'vyoh-updates',
        outcome: night === 1 || night === 9 ? 'failed' : 'ok',
      },
      14 * HOUR + night * DAY,
    ),
    run(
      {
        source: 'scripts.vyoh',
        type: 'gg.vyoh.restart',
        subject: 'vyoh',
        outcome: night < 2 ? 'failed' : 'ok',
      },
      10 * HOUR + night * DAY,
    ),
  ]);
  return {
    trouble: told.trouble ?? null,
    answeredAt: answeredAt(told),
    runs: told.isEmpty
      ? null
      : [...deploys, ...nights, ...jobs].toSorted((one, other) =>
          other.time.localeCompare(one.time),
        ),
  };
}

/** A container that ran into its limit four times. */
export function containerOf(): z.infer<typeof containerSchema> {
  const { list, from, stepSeconds } = listsOf('day', {});
  const memory = list('', 5, (ago) =>
    ago > 0.8 ? -1 : (90 + (((0.8 - ago) % 0.2) / 0.2) * 160) * MB,
  ).map((one) => (one === null || one < 0 ? null : one));
  return {
    from,
    stepSeconds,
    memoryLimitBytes: 256 * MB,
    memoryUsedBytes: memory,
    memoryUsedBytesHighest: above(memory, 0.1, 256 * MB),
  };
}
