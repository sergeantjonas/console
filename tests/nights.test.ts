import { expect, test } from 'vitest';
import type { Fact } from '../src/contract/history.ts';
import { nightsOf } from '../src/web/nights.ts';

const dump = (name: string, more = {}) => ({
  name,
  bytes: 1000,
  tested: true,
  places: ['argus', 'Backblaze'],
  ...more,
});
/** At 3:31 in Brussels on that day in December, unless it says another time. */
const night = (day: string, databases = [dump('hello')], more: Partial<Fact> = {}): Fact => ({
  id: day,
  time: day.length > 2 ? day : `2026-12-${day}T02:31:00Z`,
  outcome: 'ok',
  text: null,
  data: { databases },
  ...more,
});
const week = ['28', '27', '26', '25', '24', '23', '22'].map((day) => night(day));
const at = (now: string, more = {}) => ({ now: new Date(now), gaps: [], isLate: false, ...more });
const EVENING = '2026-12-28T18:00:00Z';
const textsOf = (...asked: Parameters<typeof nightsOf>) =>
  nightsOf(...asked).map(({ text }) => text);
const daysOf = (...asked: Parameters<typeof nightsOf>) =>
  nightsOf(...asked)
    .map(({ label }) => label)
    .join(' ');

test('waits for the night of today until it is late', () => {
  const early = '2026-12-28T00:30:00Z';
  const before = week.slice(1);
  expect(daysOf(before, at(early))).toBe('Mon Tue Wed Thu Fri Sat Sun');
  expect(textsOf(before, at(early)).at(-1)).toBe('1.0 kB');
  // Late is then the one of yesterday.
  expect(daysOf(before, at(early, { isLate: true }))).toBe('Mon Tue Wed Thu Fri Sat Sun');
  const late = at('2026-12-28T06:00:00Z', { isLate: true });
  expect(daysOf(before, late)).toBe('Tue Wed Thu Fri Sat Sun Mon');
  expect(textsOf(before, late).at(-1)).toBe('none came');
  // Someone did the one of yesterday again, in the afternoon.
  const again = night('2026-12-27T13:00:00Z');
  expect(textsOf([again, ...before], late).at(-1)).toBe('none came');
});

test('has every day once when the clock changes', () => {
  expect(daysOf([night('2026-04-01T01:30:00Z')], at('2026-04-01T02:00:00Z'))).toBe(
    'Thu Fri Sat Sun Mon Tue Wed',
  );
  expect(daysOf([night('2026-10-27T02:30:00Z')], at('2026-10-27T22:30:00Z'))).toBe(
    'Wed Thu Fri Sat Sun Mon Tue',
  );
});

test('tells a night that did not come from one that nobody can know', () => {
  const facts = week.filter(({ id }) => !['26', '24', '23', '22'].includes(id));
  const gaps = [
    // After a short one, it would have come later.
    { from: '2026-12-24T19:00:00Z', until: '2026-12-24T19:05:00Z' },
    { from: '2026-12-26T01:00:00Z', until: '2026-12-26T09:00:00Z' },
  ];
  expect(textsOf([...facts, night('23')], at(EVENING, { gaps }))).toEqual([
    'not known', // before the first one
    '1.0 kB',
    'none came',
    '1.0 kB',
    'not known', // in the gap
    '1.0 kB',
    '1.0 kB',
  ]);
});

test('calls the backup of a database good only when it is in every place', () => {
  const facts = [
    night('28', [dump('hello', { places: ['argus'] }), dump('pulse')], {
      outcome: 'failed',
      text: 'hello: not sent to Backblaze: no answer',
    }),
    night('27', [dump('hello', { tested: false }), dump('pulse')], {
      outcome: 'failed',
      text: 'hello: could not be restored',
    }),
    night('26', [dump('pulse')]),
    night('25', [dump('hello'), dump('pulse')]),
    night('24', [dump('pulse')]),
  ];
  const of = (database: string) => textsOf(facts, at(EVENING, { database })).slice(2);
  expect(of('hello')).toEqual(['not yet', '1.0 kB', 'missing', 'failed', 'failed']);
  // The night failed, and this one is fine.
  expect(of('pulse')).toEqual(Array(5).fill('1.0 kB'));
});

test('blames no database for the fault of one with a longer name', () => {
  const failed = night('28', [dump('trial'), dump('argus-trial', { places: [] })], {
    outcome: 'failed',
    text: 'the disk is almost full; argus-trial: not sent to Backblaze: no answer',
  });
  const of = (database: string) => textsOf([failed], at(EVENING, { database })).at(-1);
  expect([of('trial'), of('argus-trial')]).toEqual(['1.0 kB', 'failed']);
});

test('takes the last round of a night', () => {
  const again = night('2026-12-28T09:00:00Z', [dump('hello', { bytes: 5000 })]);
  const failed = night('28', [], { outcome: 'failed', text: 'the disk is full' });
  expect(textsOf([again, failed, ...week.slice(1)], at(EVENING)).at(-1)).toBe('5.0 kB');
});
