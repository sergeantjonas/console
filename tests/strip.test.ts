import { expect, test } from 'vitest';
import { edgesOf, stripOf } from '../src/web/strip.ts';

const H = 3_600_000;
const D = 24 * H;
const now = Date.parse('2026-12-28T18:42:10Z');
const iso = (ms: number) => new Date(ms).toISOString();
const span = (from: number, until: number | null) => ({
  from: iso(from),
  until: until === null ? null : iso(until),
});

test('has a bar for each day in Brussels, also when the clock changes', () => {
  // The last one is after each change of the clock.
  for (const at of ['2026-03-29T10:00:00Z', '2026-04-20T23:30:00Z', '2026-10-25T23:30:00Z']) {
    const edges = edgesOf('quarter', Date.parse(at));
    expect(edges).toHaveLength(91);
    const clocks = edges
      .slice(0, -1)
      .map((edge) => new Date(edge).toLocaleString('sv-SE', { timeZone: 'Europe/Brussels' }));
    expect(new Set(clocks.map((clock) => clock.slice(11)))).toEqual(new Set(['00:00:00']));
    expect(new Set(clocks.map((clock) => clock.slice(0, 10))).size).toBe(90);
  }
});

test('never calls fine what nobody saw', () => {
  const site = { watchedFrom: iso(now - 10 * D), outages: [span(now - 5 * D, now - 5 * D + H)] };
  const gaps = [span(now - 3 * D - 20 * H, now - 2 * D)];
  const strip = stripOf(site, gaps, edgesOf('quarter', now), now - 26 * H);

  expect(strip.bars.slice(0, 79)).toEqual(Array(79).fill('none'));
  // The two days in the gap, and today, because the last check was yesterday.
  expect(strip.bars.slice(-11).join(' ')).toBe('up up up up up down up none none up none');
  expect(strip.times).toBe(1);
  expect(strip.share).toBeCloseTo(1 - 1 / (10 * 24 - 26 - 44), 6);
});

test('counts an outage that lasts until the last check', () => {
  const site = { watchedFrom: iso(now - 90 * D), outages: [span(now - 3 * H, null)] };
  const strip = stripOf(site, [], edgesOf('day', now), now - H);

  expect(strip.downMs).toBe(2 * H);
  expect(strip.bars.slice(-13)).toEqual(['up', ...Array(8).fill('down'), ...Array(4).fill('none')]);
});

test('has no share when nothing was seen', () => {
  const site = { watchedFrom: iso(now), outages: [] };
  expect(stripOf(site, [], edgesOf('day', now), now)).toMatchObject({ share: null, times: 0 });
});
