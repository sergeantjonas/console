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
