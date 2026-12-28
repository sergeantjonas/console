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

const UNITS = [
  [86_400_000, 'd'],
  [3_600_000, 'h'],
  [60_000, 'min'],
] as const;

/** Such as "2 h 10 min", and seconds only when there is nothing larger. */
export function duration(ms: number): string {
  if (ms < 60_000) return `${Math.max(0, Math.round(ms / 1000))} s`;
  let left = ms;
  const parts = UNITS.map(([size, unit]) => {
    const count = Math.floor(left / size);
    left -= count * size;
    return count > 0 ? `${count} ${unit}` : '';
  });
  return parts
    .slice(0, parts[0] ? 2 : 3)
    .filter(Boolean)
    .join(' ');
}
