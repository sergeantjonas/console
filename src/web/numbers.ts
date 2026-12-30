import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { from } from '@vyoh/server/query';
import type { SignalName } from '../contract/history.ts';
import {
  type Disks,
  type Graphs,
  nowSchema,
  numbersSchema,
  type Period,
  type Run,
  runsAnswerSchema,
} from '../contract/numbers.ts';
import { bytes, dayName, moment, timeOf, weekday } from './format.ts';
import type { RoomView } from './model.ts';
import { midnight } from './strip.ts';
import { DEPLOY, RESTART } from './words.ts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const PERIODS: Record<Period, { count: number; step: number; words: string }> = {
  day: { count: 144, step: 10 * MINUTE, words: 'the last 24 hours' },
  week: { count: 168, step: HOUR, words: 'the last 7 days' },
  month: { count: 360, step: 2 * HOUR, words: 'the last 30 days' },
};

type Asked = { state: { status: string; data?: { trouble: string | null } | undefined } };
/** One that did not come is asked again soon, also of a period that changes slowly. */
const every =
  (ms: number) =>
  ({ state: { status, data } }: Asked) =>
    status === 'error' || data?.trouble ? MINUTE : ms;

export const numbersQuery = (period: Period) => {
  const ms = period === 'day' ? MINUTE : 10 * MINUTE;
  return queryOptions({
    ...from('/api/numbers', numbersSchema, { period }),
    staleTime: ms / 2,
    refetchInterval: every(ms),
    networkMode: 'always',
    // The graphs of the period before stay until the others are there.
    placeholderData: keepPreviousData,
  });
};
const eachMinute = {
  staleTime: MINUTE / 2,
  refetchInterval: MINUTE,
  networkMode: 'always',
} as const;
export const nowQuery = queryOptions({ ...from('/api/numbers/now', nowSchema), ...eachMinute });
export const runsQuery = queryOptions({ ...from('/api/runs', runsAnswerSchema), ...eachMinute });

/** The steps that all graphs share, in milliseconds. */
export type Timeline = { period: Period; from: number; step: number; count: number };

/** Without numbers the deploys and outages still need a time to stand at. */
export function timelineOf(period: Period, graphs: Graphs | null | undefined, now: Date): Timeline {
  const { count, step } = PERIODS[period];
  const end = Math.floor(now.getTime() / step) * step;
  return { period, step, count, from: graphs ? Date.parse(graphs.from) : end - count * step };
}

type Steps = Pick<Timeline, 'from' | 'step'>;
/** Where a moment lies, counted in steps. */
export const placeOf = ({ from: start, step }: Steps, at: string | number) =>
  (new Date(at).getTime() - start) / step;

/** The first step that can have a number. */
export const firstOf = (time: Timeline, since: string | null | undefined) =>
  since ? Math.max(0, Math.floor(placeOf(time, since))) : time.count;

export type Values = readonly (number | null)[];
/** The same list each time, so a graph without numbers is not drawn again. */
export const NOTHING: Record<Period, Values> = {
  day: Array(PERIODS.day.count).fill(null),
  week: Array(PERIODS.week.count).fill(null),
  month: Array(PERIODS.month.count).fill(null),
};

export const lastOf = (values: Values) => values.findLast((one) => one !== null) ?? null;
export function highestOf(...lists: Values[]): number | null {
  const seen = lists.flat().filter((one) => one !== null);
  return seen.length > 0 ? Math.max(...seen) : null;
}
export function averageOf(values: Values): number | null {
  const seen = values.filter((one) => one !== null);
  return seen.length > 0 ? seen.reduce((sum, one) => sum + one, 0) / seen.length : null;
}

/** Such as "Tue 29 Dec 03:10 to 03:20". */
export function sayStep({ from: start, step }: Steps, at: number): string {
  const [begin, end] = [new Date(start + at * step), new Date(start + (at + 1) * step)];
  return `${weekday(begin)} ${dayName(begin)} ${timeOf(begin)} to ${timeOf(end)}`;
}

/** The times below a graph, each at its part of the width. */
export function ticksOf({ period, from: start, step, count }: Timeline) {
  const end = start + (count + 1) * step;
  const days: number[] = [];
  for (let day = midnight(end); day > start - DAY; day = midnight(day - DAY / 2)) days.unshift(day);
  const at = {
    day: days.flatMap((day) => [0, 4, 8, 12, 16, 20].map((hour) => day + hour * HOUR)),
    week: days,
    month: days.filter((_, index) => (days.length - 1 - index) % 5 === 0),
  }[period];
  const say = { day: timeOf, week: weekday, month: dayName }[period];
  return at
    .map((moment) => ({ part: (moment - start) / (end - start), text: say(new Date(moment)) }))
    .filter(({ part }) => part > 0.03 && part < 0.96);
}

/** The deploys of a project as marks in its graphs. */
export const marksOf = (runs: Run[] | null, server: string, name: string, time: Timeline) =>
  (runs ?? [])
    .filter((one) => one.type === DEPLOY && one.subject === name && one.server === server)
    .filter((one) => Date.parse(one.time) >= time.from)
    .map(({ time: at, outcome, deployNumber }) => ({
      at: placeOf(time, at),
      text: `Deploy ${deployNumber ?? ''}${outcome === 'failed' ? ' failed' : ''}, ${moment(at, new Date(0))}`,
      ...(outcome === 'failed' && { state: 'danger' as const }),
    }));

/** Each run of a job as a mark, in the shape of how it went. */
export const runMarksOf = (
  runs: Run[] | null,
  { source, type, subject }: SignalName,
  time: Timeline,
) =>
  (runs ?? [])
    .filter((one) => one.source === source && one.type === type && one.subject === subject)
    .filter((one) => Date.parse(one.time) >= time.from)
    .map(({ time: at, outcome }) => {
      // As in its row: a restart that waits is no failure.
      const isWaiting = outcome === 'failed' && type === RESTART;
      const word = isWaiting
        ? 'waits for too long'
        : { ok: 'fine', skipped: 'skipped', failed: 'failed' }[outcome];
      return {
        at: placeOf(time, at),
        text: `${moment(at, new Date(0))}: ${word}`,
        ...(outcome === 'failed' && {
          state: isWaiting ? ('warning' as const) : ('danger' as const),
        }),
      };
    });

/** What several sites answer on average, without those that do not answer. */
export const averageOfEach = (lists: Values[], count: number): Values =>
  Array.from({ length: count }, (_, at) => averageOf(lists.map((list) => list[at] ?? null)));

/** Of a month, and as long again to come. */
export const timelineOfDisks = (disks: Disks): Timeline => ({
  period: 'month',
  count: PERIODS.month.count,
  step: disks.stepSeconds * 1000,
  from: Date.parse(disks.from),
});

/** How the line of a disk goes on, by the pace that pulse found. */
export function aheadOf(
  { perDay, fullOn, limit, isFilling }: RoomView,
  last: number,
  time: Timeline,
) {
  if (perDay === null) return undefined;
  const state = isFilling ? ('warning' as const) : undefined;
  const end = 2 * time.count;
  const full = fullOn ? placeOf(time, fullOn) : Number.POSITIVE_INFINITY;
  if (full <= end) return { at: full, to: limit, state };
  const days = ((time.count + 0.5) * time.step) / DAY;
  return { at: end, to: Math.min(limit, last + Math.max(0, perDay) * days), state };
}

/** What stands below the graph of a disk. Only a problem is exact. */
export function sayRoom(room: RoomView | null, now: Date): { text: string; isBad: boolean } {
  const fine = (text: string) => ({ text, isBad: false });
  if (!room) return fine('Too early to say');
  const { isFilling, perDay, fullOn, limit, size, used } = room;
  const days = fullOn ? Math.max(1, Math.round((Date.parse(fullOn) - now.getTime()) / DAY)) : null;
  const count = `about ${days} ${days === 1 ? 'day' : 'days'}`;
  const isKept = limit < size;
  if (isFilling) {
    // With little room it can be a problem without a pace.
    const text =
      days !== null && days <= 14
        ? `${isKept ? 'Copies refused' : 'Full'} in ${count}`
        : `Only ${bytes(Math.max(0, limit - used)).join(' ')} until ${isKept ? 'copies are refused' : 'it is full'}`;
    return { text, isBad: true };
  }
  if (perDay === null) return fine('Too early to say');
  if (days === null) return fine(perDay > 0 ? 'More than a year left' : 'Does not grow');
  if (days > 365) return fine('More than a year left');
  if (days > 180) return fine('More than half a year left');
  if (days > 60) return fine('A few months left');
  return fine(`${count.replace('a', 'A')} left`);
}
