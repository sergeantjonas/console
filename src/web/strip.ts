import type { SiteAnswer, Sites } from '../contract/sites.ts';

/** From and until, in milliseconds. */
type Range = readonly [from: number, until: number];
export type Reach = 'quarter' | 'day';
type Bar = 'up' | 'down' | 'none';
export type Strip = {
  bars: Bar[];
  /** Which part of the time that pulse saw it was up. null when it saw nothing. */
  share: number | null;
  /** How often it was down in this time, and for how long together. */
  times: number;
  downMs: number;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BARS = { quarter: 90, day: 96 };

const hourInBrussels = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

/** When this day began in Brussels. A day there can have 23 or 25 hours. */
export function midnight(at: number): number {
  const parts = hourInBrussels.formatToParts(at);
  const [hour = 0, minute = 0, second = 0] = parts
    .filter(({ type }) => type !== 'literal')
    .map(({ value }) => Number(value));
  const guess = at - (hour * 3600 + minute * 60 + second) * 1000 - (at % 1000);
  // Past a change of the clock it is an hour off.
  const off = Number(hourInBrussels.format(guess).slice(0, 2));
  return off === 0 ? guess : guess + (off > 12 ? 24 - off : -off) * HOUR;
}

/** Where each bar begins, and where the last one ends. */
export function edgesOf(reach: Reach, now: number): number[] {
  if (reach === 'day') {
    return Array.from(
      { length: BARS.day + 1 },
      (_, at) => now - (BARS.day - at) * (DAY / BARS.day),
    );
  }
  const edges = [now];
  let day = midnight(now);
  for (let at = 0; at < BARS.quarter; at += 1) {
    edges.unshift(day);
    // The middle of the day before, whatever the clock did.
    day = midnight(day - DAY / 2);
  }
  return edges;
}

const within = (ranges: Range[], [from, until]: Range) =>
  ranges.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, until) - Math.max(a, from)), 0);

/** `end` is the last check: what came after it is not known. */
export function stripOf(
  { watchedFrom, outages }: Pick<SiteAnswer, 'watchedFrom' | 'outages'>,
  gaps: Sites['gaps'],
  edges: number[],
  end: number,
): Strip {
  const range = ({ from, until }: Sites['gaps'][number]): Range => [
    Date.parse(from),
    until ? Date.parse(until) : end,
  ];
  const start = edges[0] ?? end;
  const down = outages.map(range);
  const away = gaps.map(range);
  const first = Math.max(Date.parse(watchedFrom), start);
  /** Pulse gives neither with overlap, so what was seen is what is left. */
  const seenIn = ([from, until]: Range) => {
    const seen: Range = [Math.max(from, first), Math.min(until, end)];
    return Math.max(0, seen[1] - seen[0]) - (seen[1] > seen[0] ? within(away, seen) : 0);
  };
  const bars = edges.slice(0, -1).map((from, at): Bar => {
    const bar: Range = [from, Math.min(edges[at + 1] ?? end, end)];
    if (within(down, bar) > 0) return 'down';
    // Of the day on which pulse began, only the time from then on counts.
    const seen = seenIn(bar);
    return seen > 0 && seen >= (bar[1] - Math.max(bar[0], first)) / 2 ? 'up' : 'none';
  });
  const all: Range = [first, end];
  const seen = seenIn(all);
  const downMs = within(down, all);
  return {
    bars,
    share: seen > 0 ? 1 - downMs / seen : null,
    times: down.filter((one) => within([one], all) > 0).length,
    downMs,
  };
}
