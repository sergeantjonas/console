import { dates, duration as durationOf, en } from '@vyoh/server/dates';

/** Such as "2026-12-28", as it is there at that moment. */
export const { dayOf } = dates('Europe/Brussels', en);

const weekdays = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels',
  weekday: 'short',
});
export const weekday = (date: Date) => weekdays.format(date);

const GB = 1024 ** 3;
const MB = 1024 ** 2;

export function bytes(value: number): [string, string] {
  if (value >= 100 * GB) return [String(Math.round(value / GB)), 'GB'];
  if (value >= GB) return [(value / GB).toFixed(1), 'GB'];
  return [String(Math.round(value / MB)), 'MB'];
}

/** Such as "4.2%". */
export const percent = (share: number) =>
  `${share < 0.0995 ? (share * 100).toFixed(1) : Math.round(share * 100)}%`;

/** Bytes in a second, with the unit that fits the largest of what stands together. */
export function rate(value: number, largest = value): [string, string] {
  const [unit, name] = largest >= MB ? [MB, 'MB/s'] : [1024, 'kB/s'];
  const much = value / unit;
  return [much < 9.95 ? much.toFixed(1) : String(Math.round(much)), name];
}

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels',
  hour: '2-digit',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Brussels',
  day: 'numeric',
  month: 'short',
});

/** Such as "28 Dec". */
export const dayName = (date: Date) => day.format(date);
/** Such as "03:10". */
export const timeOf = (date: Date) => clock.format(date);

export function moment(iso: string, now: Date): string {
  const date = new Date(iso);
  const time = clock.format(date);
  return day.format(date) === day.format(now) ? time : `${day.format(date)} ${time}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** After a minute, seconds say nothing, and after a day neither do minutes. */
export const stepOf = (ms: number) => (ms < MINUTE ? 1000 : ms < 24 * HOUR ? MINUTE : HOUR);

/** Such as "2 h 10 min", between two moments. For what goes on, there is `Lasting`. */
export const duration = (ms: number) => durationOf(ms - (ms % stepOf(ms)), en);
