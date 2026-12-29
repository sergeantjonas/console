import { inspect } from 'node:util';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { sitesSchema } from '../src/contract/sites.ts';
import { type Answer, answerSchema } from '../src/contract/state.ts';
import { buildApp } from '../src/server/app.ts';
import { askPulse, type PulseOptions } from '../src/server/pulse.ts';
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

test('an unknown path under /api gives a 404 as JSON', async () => {
  const app = buildApp({ logger: false });
  apps.push(app);
  const response = await app.inject({ method: 'GET', url: '/api/nothing-here' });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toMatchObject({ statusCode: 404, error: 'Not Found' });
});
