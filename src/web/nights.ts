import { en, size } from '@vyoh/server/dates';
import type { BarOfRow } from '@vyoh/ui/bars';
import type { Fact } from '../contract/history.ts';
import type { Sites } from '../contract/sites.ts';
import { dayName, dayOf, weekday } from './format.ts';
import { midnight } from './strip.ts';

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null;

export type Copy = {
  name: string;
  bytes: number | null;
  /** Null when its sender does not say, as for a copy that another server keeps. */
  isTested: boolean | null;
  places: string[];
  arrivedAt: string | null;
};

/** The databases that one night was about. Pulse's contract names only some of the fields. */
export function copiesIn({ data }: Pick<Fact, 'data'>): Copy[] {
  const all = data.databases ?? data.copies;
  if (!Array.isArray(all)) return [];
  return all.filter(isRec).map(({ name, bytes, tested, places, arrived }) => ({
    name: typeof name === 'string' ? name : '?',
    bytes: typeof bytes === 'number' ? bytes : null,
    isTested: typeof tested === 'boolean' ? tested : null,
    places: Array.isArray(places) ? places.map(String) : [],
    arrivedAt: typeof arrived === 'string' && !Number.isNaN(Date.parse(arrived)) ? arrived : null,
  }));
}

/** Each fault starts with what it is about, and one name can be the end of another. */
const saysWrong = (name: string, text: string) =>
  text.split('; ').some((fault) => fault.startsWith(`${name}: `));

/** A backup is only good when it was made, tested, and stored in every place. */
export function isGood({ name, bytes, isTested, places }: Copy, night: Fact): boolean {
  if (bytes === null || isTested === false) return false;
  if (night.outcome !== 'failed') return true;
  const most = Math.max(...copiesIn(night).map((one) => one.places.length));
  return places.length === most && !saysWrong(name, night.text ?? '');
}

export const bytesOf = (copies: Copy[]) => copies.reduce((sum, { bytes }) => sum + (bytes ?? 0), 0);

type Asked = {
  now: Date;
  /** The times that pulse saw nothing. */
  gaps: Sites['gaps'];
  /** Whether pulse calls the next one late. */
  isLate: boolean;
  /** Only this one. Left out, all of them together. */
  database?: string;
  /** How many. Seven when it is left out. */
  nights?: number;
};

const DAY = 86_400_000;
const HOUR = DAY / 24;
/**
 * After a shorter one, the senders bring what they could not send. A longer one can be a
 * restore of pulse, and that loses what came in since its dump.
 */
const LONG_GAP = HOUR;
/** A night does not take as long every time. */
const PATIENCE = 2 * HOUR;

/**
 * Whether it is so late on this day that the next one has to be there. By the earliest hour
 * of those before, because one that someone did again says nothing about the next.
 */
function isTimeFor(facts: Fact[], sinceMidnight: number): boolean {
  const hours = facts.map(({ time }) => Date.parse(time) - midnight(Date.parse(time)));
  return sinceMidnight > Math.min(DAY, ...hours) + PATIENCE;
}

/** The last nights as bars. A night is a day in Brussels, and its last round counts. */
export function nightsOf(
  facts: Fact[],
  { now, gaps, isLate, database, nights = 7 }: Asked,
): BarOfRow[] {
  // A name of a weekday says which one only within a week.
  const nameOf = nights > 7 ? dayName : weekday;
  const on = (day: number) => facts.find(({ time }) => dayOf(time) === dayOf(new Date(day)));
  let day = midnight(now.getTime());
  // The one of today can still come. When pulse calls it late, that can be the one of yesterday.
  if (!on(day) && !(isLate && isTimeFor(facts, now.getTime() - day))) day = midnight(day - DAY / 2);
  const bars: BarOfRow[] = [];
  let next = day + 1.5 * DAY;
  while (bars.length < nights) {
    const until = midnight(next);
    bars.unshift({ label: nameOf(new Date(day)), ...barOf(on(day), day, until) });
    next = day + DAY / 2;
    day = midnight(day - DAY / 2);
  }
  return bars;

  function barOf(fact: Fact | undefined, from: number, until: number): Omit<BarOfRow, 'label'> {
    if (!fact) {
      const oldest = facts.at(-1);
      const isBefore = !oldest || until <= Date.parse(oldest.time);
      const isInGap = gaps.some((gap) => {
        const [start, end] = [Date.parse(gap.from), gap.until ? Date.parse(gap.until) : Infinity];
        return end - start > LONG_GAP && start < until && end > from;
      });
      return isBefore || isInGap
        ? { value: null, text: 'not known' }
        : { value: null, text: 'none came', state: 'warning' };
    }
    if (fact.outcome === 'skipped') return { value: null, text: 'skipped' };
    const failed = { value: null, text: 'failed', state: 'danger' } as const;
    const copies = copiesIn(fact);
    if (!database) {
      if (fact.outcome === 'failed') return failed;
      return { value: bytesOf(copies), text: size(bytesOf(copies), en) };
    }
    const its = copies.find(({ name }) => name === database);
    if (!its) {
      // One that is new was in no night before.
      const wasThere = facts.some(
        (one) => one.time < fact.time && copiesIn(one).some(({ name }) => name === database),
      );
      return wasThere
        ? { value: null, text: 'missing', state: 'danger' }
        : { value: null, text: 'not yet' };
    }
    return isGood(its, fact) ? { value: its.bytes, text: size(its.bytes ?? 0, en) } : failed;
  }
}
