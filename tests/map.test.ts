import { expect, test } from 'vitest';
import { boxesOf, floorOf } from '../src/web/map.ts';
import { viewOf } from '../src/web/model.ts';
import { DAYS } from './samples.ts';

const GB = 1024 ** 3;
const MB = 1024 ** 2;

test('gives each project and each group of other containers its limit, and tells what is left', () => {
  const { servers, projects } = viewOf(DAYS.good, null);
  const argus = servers.find(({ name }) => name === 'vyoh-argus');
  const vyoh = servers.find(({ name }) => name === 'vyoh');
  if (!argus?.memory || !vyoh) throw new Error('This day has both servers.');
  const floor = floorOf(argus, projects);

  expect(floor?.tenants[0]).toMatchObject({ name: 'platform_deployer', status: null, limit: GB });
  expect(floor?.tenants.find(({ name }) => name === 'console')).toMatchObject({
    status: { mark: 'fine' },
    limit: 256 * MB,
  });
  const given = floor?.tenants.reduce((sum, { limit }) => sum + limit, 0) ?? 0;
  expect((floor?.free ?? 0) + given).toBe(argus.memory.total);
  // Its database has no limit. That of its other container is still given out.
  const other = floorOf(vyoh, projects);
  expect(other?.tenants.find(({ name }) => name === 'engram-prod')?.limit).toBe(GB);
  expect(other?.unlimited.map(({ name }) => name)).toContain('engram-prod/postgres');
  expect(floorOf({ ...argus, memory: null }, projects)).toBeNull();
});

test('divides all of a field by size, without overlap', () => {
  const sizes = [48, 20, 10, 10, 5, 4, 2, 1];
  const boxes = boxesOf(sizes, 200, 100);

  boxes.forEach(({ left, top, width, height }, at) => {
    expect(width * height).toBeCloseTo((sizes[at] ?? 0) * 200);
    expect(left + width).toBeLessThanOrEqual(200.001);
    expect(top + height).toBeLessThanOrEqual(100.001);
    for (const other of boxes.slice(at + 1)) {
      const wide = Math.min(left + width, other.left + other.width) - Math.max(left, other.left);
      const high = Math.min(top + height, other.top + other.height) - Math.max(top, other.top);
      expect(Math.min(wide, high)).toBeLessThan(0.001);
    }
  });
});
