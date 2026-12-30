import { expect, test } from 'vitest';
import {
  aheadOf,
  averageOfEach,
  firstOf,
  placeOf,
  runMarksOf,
  sayRoom,
  sayStep,
  ticksOf,
  timelineOf,
} from '../src/web/numbers.ts';
import { numbersOf, runsOf } from './numbers.ts';

const GB = 1024 ** 3;
const D = 86_400_000;
const now = new Date('2026-12-28T18:42:10Z');
const room = { isFilling: false, size: 75 * GB, used: 30 * GB, limit: 55 * GB };
const inDays = (days: number) => new Date(now.getTime() + days * D).toISOString();

test('says of a disk only as much as pulse knows', () => {
  const say = (more: object) => sayRoom({ ...room, perDay: GB, fullOn: null, ...more }, now).text;

  expect(sayRoom(null, now)).toEqual({ text: 'Too early to say', isBad: false });
  expect(say({ perDay: null })).toBe('Too early to say');
  expect(say({ perDay: 0 })).toBe('Does not grow');
  expect(say({})).toBe('More than a year left');
  expect(say({ fullOn: inDays(200) })).toBe('More than half a year left');
  expect(say({ fullOn: inDays(90) })).toBe('A few months left');
  expect(say({ fullOn: inDays(25) })).toBe('About 25 days left');
  expect(say({ fullOn: inDays(5.7), isFilling: true })).toBe('Copies refused in about 6 days');
  expect(say({ fullOn: inDays(0.4), isFilling: true, limit: 75 * GB })).toBe('Full in about 1 day');
  // Little room without a pace.
  expect(say({ perDay: null, isFilling: true, used: 48 * GB })).toBe(
    'Only 7.0 GB until copies are refused',
  );
});

test('draws a disk on to its limit, or to the end of the graph', () => {
  const time = { period: 'month', from: now.getTime() - 30 * D, step: D / 12, count: 360 } as const;
  const ahead = (more: object) =>
    aheadOf({ ...room, perDay: GB, fullOn: null, ...more }, 30 * GB, time);

  expect(ahead({ perDay: null })).toBeUndefined();
  expect(ahead({ fullOn: inDays(10), isFilling: true })).toEqual({
    at: 480,
    to: 55 * GB,
    state: 'warning',
  });
  expect(ahead({ perDay: GB / 10 })?.at).toBe(720);
  expect(ahead({ perDay: GB / 10 })?.to).toBeCloseTo(33 * GB, -9);
});

test('has the same steps with and without numbers', () => {
  for (const period of ['day', 'week', 'month'] as const) {
    const { graphs } = numbersOf(period);
    expect(timelineOf(period, null, now)).toEqual(timelineOf(period, graphs, now));
  }
  const time = timelineOf('day', null, now);
  expect(sayStep(time, 143)).toBe('Mon 28 Dec 19:30 to 19:40');
  expect(firstOf(time, null)).toBe(144);
  expect(firstOf(time, '2026-12-01T00:00:00Z')).toBe(0);
  expect(placeOf(time, '2026-12-28T18:40:00Z')).toBe(144);
});

test('gives each run of a job the shape of how it went', () => {
  const { runs } = runsOf();
  const time = timelineOf('week', null, now);
  const statesOf = (source: string, type: string, subject: string) =>
    runMarksOf(runs, { source, type, subject }, time).map(({ state }) => state);

  const bot = statesOf('update-bot', 'gg.vyoh.update-bot', 'vyoh-updates');
  expect(bot).toEqual([undefined, 'danger', ...Array(5).fill(undefined)]);
  // A restart that waits is no failure.
  expect(statesOf('scripts.vyoh', 'gg.vyoh.restart', 'vyoh').slice(0, 3)).toEqual([
    'warning',
    'warning',
    undefined,
  ]);
  expect(statesOf('scripts.vyoh', 'gg.vyoh.restart', 'another')).toEqual([]);
});

test('takes the average of the sites that answer', () => {
  expect(
    averageOfEach(
      [
        [10, null, null],
        [30, 40, null],
      ],
      3,
    ),
  ).toEqual([20, 40, null]);
  expect(averageOfEach([], 2)).toEqual([null, null]);
});

test('puts the days at midnight in Brussels, also when the clock changes', () => {
  const at = new Date('2026-10-27T12:00:00Z');
  const time = timelineOf('week', null, at);
  const ticks = ticksOf(time);
  const clocks = ticks.map(({ part }) =>
    new Date(time.from + Math.round(part * 169) * time.step).toLocaleTimeString('sv-SE', {
      timeZone: 'Europe/Brussels',
    }),
  );
  expect(ticks.map(({ text }) => text)).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
  expect(new Set(clocks)).toEqual(new Set(['00:00:00']));
});
