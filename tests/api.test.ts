import { inspect } from 'node:util';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Numbers, numbersSchema } from '../src/contract/numbers.ts';
import { sitesSchema } from '../src/contract/sites.ts';
import { type Answer, answerSchema } from '../src/contract/state.ts';
import { buildApp } from '../src/server/app.ts';
import { askPulse, type PulseOptions } from '../src/server/pulse.ts';
import { containerOf, runsOf } from './numbers.ts';
import { DAYS, historyOf } from './samples.ts';
import { startPulse } from './stand-in.ts';

const KEY = 'a-key-of-the-tests';
const given = DAYS.bad.state;

let pulse: Awaited<ReturnType<typeof startPulse>>;
let apps: ReturnType<typeof buildApp>[] = [];
beforeEach(async () => {
  pulse = await startPulse(KEY);
  pulse.json(given);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await Promise.all(apps.map((app) => app.close()));
  apps = [];
  await pulse.stop();
});

/** Asks pulse each time, unless the test says otherwise. */
function makeConsole(more: Partial<PulseOptions> = {}) {
  const options = { address: pulse.address, key: KEY, timeoutMs: 300, reuseMs: -1, ...more };
  const app = buildApp({ logger: false, pulse: options });
  apps.push(app);
  return async (): Promise<Answer> => {
    const response = await app.inject({ method: 'GET', url: '/api/state' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).not.toContain(KEY);
    return answerSchema.parse(response.json());
  };
}

test('passes on what pulse says, also what only its senders know', async () => {
  const { state, trouble, answeredAt } = await makeConsole()();

  expect(trouble).toBeNull();
  expect(Date.now() - Date.parse(answeredAt ?? '')).toBeLessThan(5000);
  expect(state?.problems.map(({ id }) => id)).toEqual(given?.problems.map(({ id }) => id));
  expect(state?.signals.map(({ fact }) => fact?.data)).toEqual(
    given?.signals.map(({ fact }) => fact?.data),
  );
});

test('passes on the sites, and keeps the last ones when only those stay away', async () => {
  const sites = sitesSchema.parse(DAYS.bad.sites);
  const ask = makeConsole();
  expect(await ask()).toMatchObject({ trouble: null, sites: null });
  pulse.sites = DAYS.bad.sites;
  expect((await ask()).sites).toEqual(sites);
  pulse.sites = { sites: 'none' };
  const after = await ask();

  expect(after.trouble).toBeNull();
  expect(after.sites).toEqual(sites);
});

test('does not wait long for the sites when they do not come', async () => {
  pulse.sites = 'hangs';
  const ask = makeConsole({ timeoutMs: 3000 });
  const start = performance.now();
  const { trouble, state } = await ask();

  expect(performance.now() - start).toBeLessThan(2500);
  expect(trouble).toBeNull();
  expect(state?.lastRoundAt).toBe(given?.lastRoundAt);
});

type Send = typeof pulse.answer;
const answerWith = (send: Send) => () => {
  pulse.answer = send;
};
const faults: [string, Answer['trouble'], () => void | Promise<void>][] = [
  ['is not there', 'no-answer', () => pulse.stop()],
  ['takes too long', 'no-answer', answerWith(() => {})],
  ['has a fault', 'no-answer', answerWith((response) => void response.writeHead(500).end())],
  [
    'stops halfway',
    'no-answer',
    answerWith((response) => {
      response.writeHead(200, { 'content-length': 1000 }).write('{');
      setTimeout(() => response.destroy(), 20);
    }),
  ],
  [
    'sends the console elsewhere',
    'no-answer',
    answerWith((response) => {
      response.writeHead(302, { location: 'https://example.com' }).end();
    }),
  ],
  ['leaves out a field', 'unexpected', () => pulse.json({ ...given, problems: undefined })],
  ['answers with a page', 'unexpected', answerWith((response) => void response.end('<html>'))],
];
for (const [name, trouble, breakIt] of faults) {
  test(`keeps the last answer when pulse ${name}, and says so`, async () => {
    const ask = makeConsole();
    const before = await ask();
    await breakIt();
    const after = await ask();

    expect(after).toMatchObject({ trouble, answeredAt: before.answeredAt, state: before.state });
  });
}

test('recovers when pulse answers again', async () => {
  const ask = makeConsole();
  pulse.json({});
  expect(await ask()).toMatchObject({ trouble: 'unexpected', state: null, answeredAt: null });

  pulse.json(given);
  expect(await ask()).toMatchObject({ trouble: null, state: { lastRoundAt: given?.lastRoundAt } });
});

test('tells that its key is refused', async () => {
  expect(await makeConsole({ key: 'another' })()).toMatchObject({ trouble: 'refused' });
});

test('asks nothing with the example of its key', async () => {
  const app = buildApp({ logger: false });
  apps.push(app);
  const response = await app.inject({ method: 'GET', url: '/api/state' });

  expect(response.json()).toMatchObject({ trouble: 'no-key', state: null });
});

test('asks pulse once for visitors at the same moment, and shortly after', async () => {
  const ask = makeConsole({ reuseMs: 5000 });
  await Promise.all([ask(), ask(), ask()]);
  await ask();

  expect(pulse.asked).toBe(1);
});

test('asks without a visitor once it is live, and not in the check of a new version', async () => {
  const start = async () => {
    const pulseOptions = { address: pulse.address, key: KEY };
    const app = buildApp({ logger: false, pulse: pulseOptions });
    apps.push(app);
    await app.ready();
  };
  vi.stubEnv('DEPLOY_NUMBER', '1');
  vi.stubEnv('DEPLOY_CHECK', 'true');
  await start();
  await new Promise((done) => setTimeout(done, 100));
  expect(pulse.asked).toBe(0);

  vi.stubEnv('DEPLOY_CHECK', 'false');
  await start();
  await vi.waitFor(() => expect(pulse.asked).toBe(1));
});

test('writes in its log that pulse is gone, and never the key', async () => {
  const lines: string[] = [];
  const log = {
    warn: (details: object, message: string) =>
      void lines.push(message, inspect(details, { depth: 9 })),
    info: (_details: object, message: string) => void lines.push(message),
  };
  const never = new AbortController().signal;
  const options = { address: pulse.address, key: KEY, reuseMs: -1 };
  const { state: ask } = askPulse(options, log, never);
  await ask();
  await pulse.stop();
  await ask();
  await ask();

  expect(lines.filter((line) => line === 'pulse does not answer')).toHaveLength(1);
  expect(lines.join()).not.toContain(KEY);
});

test('gives the history of what is on the page, and of nothing else', async () => {
  const app = buildApp({
    logger: false,
    pulse: { address: pulse.address, key: KEY, timeoutMs: 300 },
  });
  apps.push(app);
  const look = (query: Record<string, string>) => app.inject({ url: '/api/history', query });
  const name = { source: 'deployer.vyoh', type: 'gg.vyoh.deploy', subject: 'hello' };
  expect((await look(name)).statusCode).toBe(404);
  await app.inject('/api/state');

  // Pulse has a fault, and later another form.
  expect((await look(name)).statusCode).toBe(503);
  pulse.facts = { facts: 'none' };
  expect((await look(name)).statusCode).toBe(503);
  pulse.facts = historyOf('gg.vyoh.deploy', 'hello');
  const good = await look(name);
  expect(good.statusCode).toBe(200);
  expect(good.headers['cache-control']).toBe('no-store');
  expect(good.json().facts).toHaveLength(15);
  expect(good.body).not.toContain(KEY);
  expect(pulse.askedFor.at(-1)).toBe(
    '/api/facts?source=deployer.vyoh&type=gg.vyoh.deploy&subject=hello&most=60',
  );

  const asked = pulse.askedFor.length;
  expect((await look({ ...name, subject: 'something-else' })).statusCode).toBe(404);
  expect((await look({ type: name.type })).statusCode).toBe(400);
  expect(pulse.askedFor).toHaveLength(asked);
});

const OF_SERVER = [
  'processor',
  'processorHighest',
  'memoryUsedBytes',
  'memoryUsedBytesHighest',
  'diskUsedBytes',
  'receivedBytesPerSecond',
  'receivedBytesPerSecondHighest',
  'sentBytesPerSecond',
  'sentBytesPerSecondHighest',
];
const serversFrom = (from: string, list: (number | null)[]) => ({
  from,
  stepSeconds: 600,
  servers: [
    {
      name: 'vyoh',
      since: from,
      cores: 4,
      memoryBytes: 8,
      diskBytes: 9,
      ...Object.fromEntries(OF_SERVER.map((name) => [name, list])),
    },
  ],
});
const sitesFrom = (from: string, answerMs: (number | null)[]) => ({
  from,
  stepSeconds: 600,
  sites: [{ address: 'vyoh.gg', since: null, answerMs }],
});
function makeNumbers() {
  const app = buildApp({
    logger: false,
    pulse: { address: pulse.address, key: KEY, timeoutMs: 300, numbersTimeoutMs: 300, reuseMs: -1 },
  });
  apps.push(app);
  return app;
}

test('puts the numbers on the same steps, and keeps the last ones of what stays away', async () => {
  const app = makeNumbers();
  const ask = async () => {
    const response = await app.inject('/api/numbers?period=day');
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).not.toContain(KEY);
    numbersSchema.parse(response.json());
    // As it was sent, because the schema would leave out what is too much.
    return response.json<Numbers>();
  };
  expect(await ask()).toMatchObject({ trouble: 'no-answer', answeredAt: null, graphs: null });

  const month = serversFrom('2026-11-28T18:00:00.000Z', [1, 2, 3]);
  pulse.numbers = {
    '/api/numbers/servers?period=day': serversFrom('2026-12-28T18:10:00.000Z', [1, 2, 3]),
    '/api/numbers/servers?period=month': month,
    '/api/numbers/projects?period=day': {
      from: '2026-12-28T18:10:00.000Z',
      stepSeconds: 600,
      projects: [],
    },
    '/api/numbers/sites?period=day': sitesFrom('2026-12-28T18:00:00.000Z', [10, 20, 30]),
  };
  const first = await ask();
  expect(first).toMatchObject({ trouble: null, period: 'day' });
  expect(first.graphs?.from).toBe('2026-12-28T18:10:00.000Z');
  expect(first.graphs?.servers[0]?.processor).toEqual([1, 2, 3]);
  // They began a step earlier, and their last step is not there yet.
  expect(first.graphs?.sites[0]?.answerMs).toEqual([20, 30, null]);
  expect(first.disks?.servers).toEqual([
    { name: 'vyoh', since: month.from, diskUsedBytes: [1, 2, 3] },
  ]);

  delete pulse.numbers['/api/numbers/sites?period=day'];
  pulse.numbers['/api/numbers/servers?period=day'] = serversFrom(
    '2026-12-28T18:20:00.000Z',
    [2, 3, 4],
  );
  const later = await ask();
  expect(later.trouble).toBe('no-answer');
  expect(later.graphs?.servers[0]?.processor).toEqual([2, 3, 4]);
  expect(later.graphs?.sites[0]?.answerMs).toEqual([30, null, null]);

  // Without the month only the disks are old, and nothing says that the rest is.
  pulse.numbers['/api/numbers/sites?period=day'] = sitesFrom('2026-12-28T18:20:00.000Z', [1, 2, 3]);
  delete pulse.numbers['/api/numbers/servers?period=month'];
  const withoutMonth = await ask();
  expect(withoutMonth.trouble).toBeNull();
  expect(withoutMonth.disks?.from).toBe(month.from);
  expect((await app.inject('/api/numbers?period=year')).statusCode).toBe(400);
});

test('keeps the numbers of now and the runs, and says when they break the contract', async () => {
  const app = makeNumbers();
  pulse.numbers = {
    '/api/numbers/now': { servers: [], projects: [], sites: [{ address: 'a', answerMs: 12 }] },
    '/api/runs': { runs: runsOf().runs },
  };
  const now = () => app.inject('/api/numbers/now').then((one) => one.json());
  const runs = () => app.inject('/api/runs').then((one) => one.json());
  expect(await now()).toMatchObject({ trouble: null, latest: { sites: [{ answerMs: 12 }] } });
  expect((await runs()).runs).toEqual(runsOf().runs);

  pulse.numbers = { '/api/numbers/now': { servers: 'none' } };
  expect(await now()).toMatchObject({
    trouble: 'unexpected',
    latest: { sites: [{ answerMs: 12 }] },
  });
  expect(await runs()).toMatchObject({ trouble: 'no-answer', runs: runsOf().runs });
});

test('gives the memory of a container only while a problem with it is open', async () => {
  const app = makeNumbers();
  const look = (server: string, name: string) =>
    app.inject({ url: '/api/numbers/container', query: { server, name } });
  expect((await look('vyoh-argus', 'artifacts/app')).statusCode).toBe(404);
  await app.inject('/api/state');

  expect((await look('vyoh-argus', 'artifacts/app')).statusCode).toBe(503);
  const path = '/api/numbers/container?server=vyoh-argus&name=artifacts%2Fapp';
  pulse.numbers = { [path]: containerOf() };
  expect((await look('vyoh-argus', 'artifacts/app')).json()).toEqual(containerOf());
  expect((await look('vyoh', 'artifacts/app')).statusCode).toBe(404);
  expect((await look('vyoh-argus', 'pulse/app')).statusCode).toBe(404);
  expect(new Set(pulse.askedFor)).toEqual(new Set([path]));
});

test('an unknown path under /api gives a 404 as JSON', async () => {
  const app = buildApp({ logger: false });
  apps.push(app);
  const response = await app.inject({ method: 'GET', url: '/api/nothing-here' });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toMatchObject({ statusCode: 404, error: 'Not Found' });
});
