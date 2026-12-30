import type { NowAnswer, Numbers, Run, RunsAnswer } from '../src/contract/numbers.ts';
import type { SitesGivenByPulse as Sites } from '../src/contract/sites.ts';
import type { Answer, GivenByPulse as State } from '../src/contract/state.ts';
import type { Answers, Shot, StoryShot } from './pictures.ts';

// What the pictures in portfolio/ show. All of it is made up: the servers, the projects, the
// sites and every number. The samples of the tests have real names, so nothing here uses them.

/** The time in the pictures. */
export const NOW = '2026-12-28T19:42:10+01:00';

const now = Date.parse(NOW);
const [MB, GB] = [1024 ** 2, 1024 ** 3];
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(now - ms).toISOString();

const servers = [
  { name: 'oak', memory: 32 * GB, disk: 240 * GB, used: 96 * GB, perDay: 0.2 * GB, busy: 1 },
  { name: 'willow', memory: 4 * GB, disk: 40 * GB, used: 25 * GB, perDay: 1.5 * GB, busy: 0.5 },
];
/** `memory` is what it uses, of what it may use, in MB. */
const projects = [
  { name: 'recipes', server: 'oak', memory: 212, limit: 512, deploy: 41, deployed: 5.2 * HOUR },
  { name: 'trains', server: 'oak', memory: 164, limit: 512, deploy: 18, deployed: 3 * DAY },
  { name: 'garden', server: 'willow', memory: 118, limit: 256, deploy: 27, deployed: 11 * HOUR },
  { name: 'weather', server: 'willow', memory: 71, limit: 256, deploy: 9, deployed: 8 * DAY },
];
const sites: [address: string, group: string, answerMs: number, downFor?: [number, number]][] = [
  ['recipes.example', 'sites', 74],
  ['trains.example', 'sites', 112],
  ['garden.example', 'sites', 58],
  ['weather.example', 'sites', 91],
  ['api.trains.example', 'services', 38],
  ['pictures.example', 'services', 146],
  ['books.example', 'family', 183],
  ['radio.example', 'family', 127, [9.4 * HOUR, 40 * MINUTE]],
  ['calendar.example', 'family', 66],
  ['photos.example', 'family', 238],
];

/** The same number for the same place, every time. From 0 to 1. */
function noise(seed: number, at: number): number {
  let x = Math.imul(at + 1, 374_761_393) ^ Math.imul(seed + 7, 668_265_263);
  x = Math.imul(x ^ (x >>> 13), 1_274_126_177);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
}
/** Goes up and down as a day does: quiet at night, with its top in the evening. From 0 to 1. */
function busyAt(seed: number, time: number): number {
  // One hour ahead of UTC, as Brussels is in winter.
  const hour = (time / HOUR + 1) % 24;
  const evening = Math.exp(-((hour - 20) ** 2) / 14);
  const morning = Math.exp(-((hour - 9) ** 2) / 8) * 0.5;
  return Math.min(1, 0.12 + 0.6 * Math.max(evening, morning) + 0.26 * noise(seed, time / MINUTE));
}

const step = 10 * MINUTE;
const count = 144;
const from = Math.floor(now / step) * step - count * step;
const list = (of: (time: number, at: number) => number | null) =>
  Array.from({ length: count }, (_, at) => of(from + at * step, at));
const above = (values: (number | null)[], by: number, most: number) =>
  values.map((one, at) => one && Math.min(most, one * (1 + by * noise(at, 3))));

const numbersOfServers = servers.map(({ name, memory, disk, used, busy }, seed) => {
  const processor = list((time) => 0.02 + 0.3 * busy * busyAt(seed, time));
  const memoryUsed = list((time) => memory * (0.34 + 0.12 * busyAt(seed + 10, time)));
  const received = list((time) => 2.4 * MB * busy * busyAt(seed + 20, time));
  const sent = list((time) => 5.8 * MB * busy * busyAt(seed + 30, time));
  return {
    name,
    since: ago(30 * DAY),
    memoryBytes: memory,
    diskBytes: disk,
    processor,
    processorHighest: above(processor, 1.2, 1),
    memoryUsedBytes: memoryUsed,
    memoryUsedBytesHighest: above(memoryUsed, 0.12, memory),
    diskUsedBytes: list(() => used),
    receivedBytesPerSecond: received,
    receivedBytesPerSecondHighest: above(received, 0.8, 90 * MB),
    sentBytesPerSecond: sent,
    sentBytesPerSecondHighest: above(sent, 0.8, 90 * MB),
  };
});
const numbersOfProjects = projects.map(({ name, server, memory, limit, deployed }, seed) => {
  // It starts small again after a deploy, and grows until it has what it needs.
  const used = list((time) => {
    const age = time - (now - deployed);
    const part = age < 0 ? 0.97 : 0.62 + 0.38 * Math.min(1, age / (4 * HOUR));
    return memory * MB * (part + 0.08 * (busyAt(seed + 40, time) - 0.5));
  });
  const processor = list((time) => 0.004 + 0.05 * busyAt(seed + 50, time));
  return {
    name,
    server,
    since: ago(30 * DAY),
    memoryUsedBytes: used,
    memoryUsedBytesHighest: above(used, 0.14, limit * MB),
    processor,
    processorHighest: above(processor, 2, 1),
  };
});
const numbersOfSites = sites.map(([address, , usual, down], seed) => ({
  address,
  since: ago(30 * DAY),
  answerMs: list((time) => {
    const isDown = down && time + step > now - down[0] && time < now - down[0] + down[1];
    return isDown ? null : usual * (0.75 + 0.6 * busyAt(seed + 60, time));
  }),
}));

const numbers: Numbers = {
  trouble: null,
  answeredAt: ago(3000),
  period: 'day',
  graphs: {
    from: new Date(from).toISOString(),
    stepSeconds: step / 1000,
    servers: numbersOfServers,
    projects: numbersOfProjects,
    sites: numbersOfSites,
  },
  disks: {
    from: new Date(Math.floor(now / (2 * HOUR)) * 2 * HOUR - 30 * DAY).toISOString(),
    stepSeconds: 7200,
    servers: servers.map(({ name, used, perDay }) => ({
      name,
      since: ago(30 * DAY),
      // The one that fills up does so since a week. Before that it grew as slowly as the other.
      diskUsedBytes: Array.from({ length: 360 }, (_, at) => {
        const days = (360 - at) / 12;
        const slow = Math.min(perDay, 0.15 * GB);
        return used - Math.min(days, 7) * perDay - Math.max(0, days - 7) * slow;
      }),
    })),
  },
};

const latest: NowAnswer = {
  trouble: null,
  answeredAt: ago(3000),
  latest: {
    servers: numbersOfServers.map((one) => ({
      name: one.name,
      processor: one.processor.at(-1) ?? null,
      receivedBytesPerSecond: one.receivedBytesPerSecond.at(-1) ?? null,
      sentBytesPerSecond: one.sentBytesPerSecond.at(-1) ?? null,
    })),
    projects: numbersOfProjects.map(({ name, server, processor }) => ({
      name,
      server,
      processor: processor.at(-1) ?? null,
    })),
    sites: numbersOfSites.map(({ address, answerMs }) => ({
      address,
      answerMs: answerMs.at(-1) ?? null,
    })),
  },
};

/** 3:30 in the night, that many nights ago. */
const night = (nights: number) =>
  new Date(Date.parse(`${NOW.slice(0, 10)}T03:30:40+01:00`) - nights * DAY).toISOString();
const databasesOf = (server: string, nights: number) =>
  projects
    .filter((one) => one.server === server)
    .map(({ name, memory }) => ({
      name,
      bytes: (memory * 180 - nights * 210) * 1000,
      tested: true,
      places: ['oak', 'willow', 'abroad'].filter((place) => place !== server),
    }));

/** It runs every `every`, and the last time was `last` ago. `at` counts back from that one. */
type Job = {
  name: Pick<Run, 'source' | 'type' | 'subject'> & { server?: string };
  every: number;
  last: number;
  failed?: { at: number; text: string };
};
const jobs: Job[] = [
  {
    name: { source: 'trains', type: 'gg.vyoh.job', subject: 'Timetables' },
    every: HOUR,
    last: 0.4 * HOUR,
  },
  {
    name: { source: 'weather', type: 'gg.vyoh.job', subject: 'Forecasts' },
    every: 3 * HOUR,
    last: 1.7 * HOUR,
    failed: { at: 3, text: 'The forecast did not come.' },
  },
  {
    name: { source: 'garden', type: 'gg.vyoh.job', subject: 'Watering plan' },
    every: 12 * HOUR,
    last: 1.2 * HOUR,
  },
  {
    name: { source: 'update-bot', type: 'gg.vyoh.update-bot', subject: 'updates' },
    every: 6 * HOUR,
    last: 4.6 * HOUR,
  },
  ...servers.map(({ name }, at) => ({
    name: {
      source: `scripts.${name}`,
      type: 'gg.vyoh.system-updates',
      subject: name,
      server: name,
    },
    every: DAY,
    last: (13.2 - at * 0.4) * HOUR,
  })),
];

const run = (more: Pick<Run, 'source' | 'type' | 'subject' | 'time'> & Partial<Run>): Run => ({
  server: null,
  outcome: 'ok',
  text: null,
  deployNumber: null,
  databases: null,
  ...more,
});
const runs: RunsAnswer = {
  trouble: null,
  answeredAt: ago(3000),
  runs: [
    ...projects.map(({ name, server, deploy, deployed }) =>
      run({
        source: `deployer.${server}`,
        type: 'gg.vyoh.deploy',
        subject: name,
        server,
        time: ago(deployed),
        deployNumber: deploy,
      }),
    ),
    ...Array.from({ length: 14 }, (_, nights) =>
      servers.map(({ name }) =>
        run({
          source: `backups.${name}`,
          type: 'gg.vyoh.backups',
          subject: name,
          server: name,
          time: night(nights),
          databases: databasesOf(name, nights),
        }),
      ),
    ).flat(),
    ...jobs.flatMap(({ name, every, last, failed }) =>
      // As far back as the backups, so that a longer period has them too.
      Array.from({ length: Math.ceil((14 * DAY) / every) }, (_, at) =>
        run({
          ...name,
          time: ago(last + at * every),
          ...(at === failed?.at && { outcome: 'failed', text: failed.text }),
        }),
      ),
    ),
  ].toSorted((one, other) => other.time.localeCompare(one.time)),
};

type Signal = State['signals'][number];
type Told = Pick<Signal, 'source' | 'type' | 'subject'> & {
  at: string;
  server?: string;
  project?: string;
  text?: string;
  data?: Record<string, unknown>;
};
const signal = ({ at, server, project, text, data = {}, ...name }: Told): Signal => ({
  ...name,
  server: server ?? null,
  project: project ?? null,
  state: text ? 'failed' : 'fine',
  why: null,
  since: at,
  lastOkAt: at,
  fact: {
    id: `${name.type}/${name.subject}`,
    time: at,
    receivedAt: at,
    outcome: text ? 'failed' : 'ok',
    nextBefore: null,
    text: text ?? null,
    data,
  },
});

const commit = (seed: number) =>
  Array.from({ length: 40 }, (_, at) => Math.floor(noise(seed, at) * 16).toString(16)).join('');

const disk = { source: 'pulse', type: 'gg.vyoh.disk' };
/** A day on which one thing needs the owner: the disk of willow fills up. */
const state: State = {
  lastRoundAt: ago(8000),
  problems: [
    {
      id: 'disk',
      kind: 'disk-fills-up',
      subject: 'willow',
      server: 'willow',
      since: ago(16 * HOUR),
      openedAt: ago(16 * HOUR),
      parts: [{ ...disk, subject: 'willow' }],
      message: 'sent',
    },
  ],
  missed: [],
  signals: [
    ...servers.map(({ name, memory, disk, used }, seed) =>
      signal({
        source: `deployer.${name}`,
        type: 'gg.vyoh.server',
        subject: name,
        server: name,
        at: ago(24_000 + seed * 9000),
        data: {
          projects: projects
            .filter(({ server }) => server === name)
            .map((one) => ({
              name: one.name,
              address: `${one.name}.example`,
              live: { deployNumber: one.deploy, commit: commit(one.deploy) },
              wanted: { deployNumber: one.deploy, commit: commit(one.deploy) },
              hold: null,
            })),
          containers: projects
            .filter(({ server }) => server === name)
            .map((one) => ({
              name: `${one.name}/app`,
              status: 'running',
              restarts: 0,
              memory: one.memory * MB,
              memoryLimit: one.limit * MB,
            })),
          databases: projects.filter(({ server }) => server === name).map((one) => one.name),
          disk: { free: disk - used, total: disk },
          memory: { available: memory * 0.56, total: memory },
        },
      }),
    ),
    ...projects.map(({ name, server, deploy, deployed }) =>
      signal({
        source: `deployer.${server}`,
        type: 'gg.vyoh.deploy',
        subject: name,
        server,
        project: name,
        at: ago(deployed),
        data: { deployNumber: deploy, commit: commit(deploy), result: 'live' },
      }),
    ),
    ...servers.map(({ name, disk: size, used, perDay }) =>
      signal({
        ...disk,
        subject: name,
        server: name,
        at: ago(16 * HOUR),
        data: { used, size, limit: size, perDay, fullOn: ago((-(size - used) / perDay) * DAY) },
        ...(name === 'willow' && {
          text: 'It grew 11 GB in 7 days, and 15 GB is left. At that pace it is full in about 10 days.',
        }),
      }),
    ),
    ...servers.map(({ name }) =>
      signal({
        source: `backups.${name}`,
        type: 'gg.vyoh.backups',
        subject: name,
        server: name,
        at: night(0),
        data: { databases: databasesOf(name, 0) },
      }),
    ),
    ...jobs.map(({ name, last }) => signal({ ...name, at: ago(last) })),
  ],
};

const watched: Sites = {
  now: ago(3000),
  checkedAt: ago(20_000),
  groups: [
    { id: 'sites', name: 'Sites and apps' },
    { id: 'services', name: 'Services' },
    { id: 'family', name: 'For the family' },
  ],
  gaps: [],
  sites: sites.map(([address, group, , down]) => {
    const outages = down ? [{ from: ago(down[0]), until: ago(down[0] - down[1]) }] : [];
    return {
      name: address,
      address,
      group,
      state: 'up',
      since: outages[0]?.until ?? ago(90 * DAY),
      watchedFrom: ago(90 * DAY),
      outages,
    };
  }),
};

const answer: Answer = {
  now: new Date(now).toISOString(),
  trouble: null,
  answeredAt: ago(3000),
  state,
  sites: watched,
};

/** What the page asks, as it asks it, and what it hears. */
export const answers: Answers = {
  '/api/state': { json: answer },
  '/api/numbers?period=day': { json: numbers },
  '/api/numbers/now': { json: latest },
  '/api/runs': { json: runs },
};

const day: Shot = {
  path: '/',
  ready: async (page) => {
    await page.getByRole('heading', { level: 1 }).filter({ hasNotText: 'Asking' }).waitFor();
    await page.getByText('photos.example').first().waitFor();
    await page
      .getByRole('img', { name: /^Disk of willow/ })
      .first()
      .waitFor();
  },
};

/** The same day in the other view. */
const timeline: Shot = {
  path: '/?view=timeline',
  colours: 'dark',
  ready: async (page) => {
    await page.getByRole('img', { name: /^Timetables, .*: ran \d+ times$/ }).waitFor();
    await page
      .getByRole('img', { name: /^Disk of willow/ })
      .first()
      .waitFor();
  },
};

/** For the room in Prism, and for when someone shares the link. */
export const room: { laptop: Shot; phone: Shot } = {
  laptop: { ...day, colours: 'dark' },
  phone: { ...day, colours: 'dark' },
};
export const share: Shot = day;

/** For the story, by the name that story.md uses: `day` is `day-1440.webp`. */
export const story: Record<string, StoryShot> = {
  day: { ...day, height: 1870 },
  timeline: { ...timeline, height: 2164 },
};
