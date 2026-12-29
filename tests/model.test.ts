import { expect, test } from 'vitest';
import type { Problem } from '../src/contract/state.ts';
import { type View, viewOf } from '../src/web/model.ts';
import { wordsOf } from '../src/web/words.ts';
import { DAYS } from './samples.ts';

const marksOf = ({ servers, projects }: View) =>
  Object.fromEntries([...servers, ...projects].map(({ name, status }) => [name, status.mark]));

test('on a good day all is fine', () => {
  const view = viewOf(DAYS.good, null);

  expect(view).toMatchObject({ doubt: null, problems: [], unknown: 0 });
  expect(new Set(Object.values(marksOf(view)))).toEqual(new Set(['fine']));
});

test('each state has its mark, and what a silent server reported is unknown', () => {
  expect(marksOf(viewOf(DAYS.bad, null))).toEqual({
    vyoh: 'late',
    hello: 'unknown',
    'vyoh-argus': 'fine',
    'argus-trial': 'broken',
    artifacts: 'broken',
    console: 'fine',
    pulse: 'fine',
  });
});

test('says which container is wrong, and gives none of a silent server a state', () => {
  const { projects, servers } = viewOf(DAYS.bad, null);
  const artifacts = projects.find(({ name }) => name === 'artifacts');

  expect(artifacts?.containers).toMatchObject([
    { name: 'app', status: { mark: 'broken', word: 'restarting' }, memory: null },
    { name: 'database', status: null },
  ]);
  expect(servers.find(({ name }) => name === 'vyoh')?.others.map((one) => one.status)).toEqual(
    Array(10).fill(null),
  );
});

test('a container that is done has a word and no mark', () => {
  const project = viewOf(DAYS.strange, null).projects.find(({ name }) => name === 'vyoh-gg');

  expect(project?.containers.at(-1)).toMatchObject({
    name: 'migrate',
    status: { mark: null, word: 'exited' },
  });
  // Pulse says nothing about its deploys, so nobody knows that it is fine.
  expect(project?.status.mark).toBe('unknown');
});

test('says what is wanted only when that is not live, and since when it is held', () => {
  const { projects } = viewOf(DAYS.bad, null);
  const [trial, , , , pulse] = projects;

  expect(trial).toMatchObject({ live: { deployNumber: 6 }, wanted: { deployNumber: 7 } });
  expect(pulse).toMatchObject({ wanted: null, heldSince: '2026-12-27T16:42:10.000Z' });
});

test.each([
  ['pulse does not answer', DAYS.away, null, 'no-answer'],
  ['pulse does no rounds', DAYS.stopped, null, 'stopped'],
  ['the console does not answer', DAYS.bad, 'no-console', 'no-console'],
] as const)('nothing is fine or broken when %s', (_name, answer, ofPage, doubt) => {
  const view = viewOf(answer, ofPage);

  expect(view.doubt).toBe(doubt);
  expect(new Set(Object.values(marksOf(view)))).toEqual(new Set(['unknown']));
});

const problem = (more: Partial<Problem>): Problem => ({
  id: '1',
  kind: 'failed',
  subject: null,
  server: null,
  since: '2026-12-28T18:00:00Z',
  parts: [],
  message: 'sent',
  ...more,
});

test('shows a kind that it does not know by its own name and its subject', () => {
  expect(wordsOf(problem({ kind: 'disk-on-fire', subject: 'vyoh' }), undefined)).toEqual({
    status: { mark: 'broken', word: 'disk on fire' },
    title: 'vyoh',
  });
});

test('names a sender that never reported', () => {
  const parts = [{ source: 'backups.vyoh', type: 'gg.vyoh.backups', subject: null }];

  expect(wordsOf(problem({ kind: 'late', parts }), undefined)).toMatchObject({
    title: 'backups.vyoh',
    status: { mark: 'late', word: 'never reported' },
  });
});

const siteOf = (view: View, address: string) =>
  view.groups?.flatMap(({ sites }) => sites).find((one) => one.address === address);

test('says what else belongs to a problem', () => {
  const linesOf = (view: View) => view.problems.map(({ also }) => also);
  expect(linesOf(viewOf(DAYS.bad, null))).toEqual([[], [], [], ['Also down: artifacts.vyoh.gg']]);
  // Of these all parts count alike, so the first is not left out, and none stands there twice.
  expect(linesOf(viewOf(DAYS.manyDown, null))).toEqual([
    [
      'Down: sonarr.vyoh.gg, radarr.vyoh.gg, bazarr.vyoh.gg, hydra.vyoh.gg, nzb.vyoh.gg, deluge.vyoh.gg, tautulli.vyoh.gg',
      'Not known now: files.vyoh.gg',
    ],
    ['Silent: Server vyoh, Server vyoh-argus'],
    ['Still to report: The backups of vyoh, the system updates of vyoh, drill'],
  ]);
  // While pulse is silent, nobody knows whether it still is.
  expect(linesOf(viewOf(DAYS.away, null)).at(-1)).toEqual(['Not known now: artifacts.vyoh.gg']);
  expect(viewOf(DAYS.manyDown, null).problems[0]).toMatchObject({
    title: 'Every site of Media',
    text: null,
  });
});

test('gives each site its state, and why it is down', () => {
  const view = viewOf(DAYS.bad, null);

  expect(view.groups?.map(({ sites }) => sites.length)).toEqual([8, 3, 9]);
  expect(siteOf(view, 'artifacts.vyoh.gg')).toMatchObject({
    status: { mark: 'broken' },
    reason: 'it answered 502',
    lastCheck: null,
  });
  expect(view.projects.find(({ name }) => name === 'artifacts')?.site).toMatchObject({
    status: { mark: 'broken' },
  });
});

test('knows of no site how it is when the last check is old, or pulse is silent', () => {
  for (const day of ['sitesOld', 'away', 'stopped', 'sitesUnknown'] as const) {
    const sites = viewOf(DAYS[day], null).groups?.flatMap((group) => group.sites) ?? [];
    expect(sites).toHaveLength(20);
    expect(new Set(sites.map(({ status }) => status.mark))).toEqual(new Set(['unknown']));
    // Pulse went on checking on that day, so there it is not the check that is old.
    expect(sites.every(({ lastCheck }) => lastCheck === null)).toBe(day === 'sitesUnknown');
  }
});

test.each([
  ['backups', 'The backups of vyoh failed'],
  ['copies', 'The copies on vyoh are not all there'],
  ['drill', 'The copies at vyoh cannot all be used'],
  ['system-updates', 'Server vyoh does not get its system updates'],
  ['restart', 'Server vyoh has to be restarted'],
  ['update-bot', 'The update bot failed'],
])('has words for a failure of %s', (type, sentence) => {
  const part = { source: 'someone', type: `gg.vyoh.${type}`, subject: 'vyoh' };
  const about = { id: '1', kind: 'failed', subject: 'vyoh', server: 'vyoh', since: '' };
  const problem: Problem = { ...about, parts: [part], message: 'sent' };
  const { title, status } = wordsOf(problem, undefined);

  expect(`${title} ${status.word}`).toBe(sentence);
});
