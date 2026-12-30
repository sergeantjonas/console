import type { ContainerView, ProjectView, ServerView, Status } from './model.ts';

/** What may use memory on a server: a project, or other containers that belong together. */
export type Tenant = {
  name: string;
  /** Null for what is no project. */
  status: Status | null;
  /** Of its containers with a limit. Null when one of these does not say. */
  used: number | null;
  limit: number;
};
export type Floor = {
  tenants: Tenant[];
  /** What no limit has claimed. Less than nothing when more is given out than there is. */
  free: number;
  /** Containers that can use whatever is left, so they have no size on the map. */
  unlimited: { name: string; used: number | null }[];
};

/** Such as "engram" of "engram/api". */
const ownerOf = (container: string) => container.split('/')[0] ?? container;

/** By its limits, because these say what still fits, whatever is used right now. */
export function floorOf(server: ServerView, projects: ProjectView[]): Floor | null {
  if (!server.memory) return null;
  const others = Map.groupBy(server.others, ({ name }) => ownerOf(name));
  const all: { name: string; status: Status | null; containers: ContainerView[] }[] = [
    ...projects
      .filter((one) => one.server === server.name)
      .map(({ name, status, containers }) => ({
        name,
        status,
        containers: containers.map((one) => ({ ...one, name: `${name}/${one.name}` })),
      })),
    ...[...others].map(([name, containers]) => ({ name, status: null, containers })),
  ];
  const tenants: Tenant[] = [];
  const unlimited: Floor['unlimited'] = [];
  for (const { name, status, containers } of all) {
    let limit = 0;
    let used: number | null = 0;
    for (const { name: container, memory, limit: its } of containers) {
      if (its) {
        limit += its;
        used = used === null || memory === null ? null : used + memory;
      } else unlimited.push({ name: container, used: memory });
    }
    if (limit > 0) tenants.push({ name, status, used, limit });
  }
  tenants.sort((one, other) => other.limit - one.limit);
  const given = tenants.reduce((sum, { limit }) => sum + limit, 0);
  return { tenants, free: server.memory.total - given, unlimited };
}

type Box = { left: number; top: number; width: number; height: number };

/**
 * Divides a field by size, the largest first and each as square as it can be: a squarified
 * treemap, after Bruls, Huizing and Van Wijk.
 */
export function boxesOf(sizes: number[], width: number, height: number): Box[] {
  const total = sizes.reduce((sum, one) => sum + one, 0);
  const areas = sizes.map((one) => (one / total) * width * height);
  const boxes: Box[] = [];
  let [left, top, wide, high] = [0, 0, width, height];
  let at = 0;
  while (at < areas.length) {
    const side = Math.min(wide, high);
    /** How far the worst of a row is from a square. */
    const stretchOf = (row: number[]) => {
      const sum = row.reduce((all, one) => all + one, 0);
      const thick = sum / side;
      return Math.max(...row.map((one) => Math.max((thick * thick) / one, one / (thick * thick))));
    };
    let end = at + 1;
    while (
      end < areas.length &&
      stretchOf(areas.slice(at, end + 1)) <= stretchOf(areas.slice(at, end))
    )
      end += 1;
    const row = areas.slice(at, end);
    const thick = row.reduce((sum, one) => sum + one, 0) / side;
    let along = 0;
    for (const area of row) {
      const long = area / thick;
      boxes.push(
        wide >= high
          ? { left, top: top + along, width: thick, height: long }
          : { left: left + along, top, width: long, height: thick },
      );
      along += long;
    }
    if (wide >= high) [left, wide] = [left + thick, wide - thick];
    else [top, high] = [top + thick, high - thick];
    at = end;
  }
  return boxes;
}

/** As the value of `inset`, in parts of the field. */
export function insetsOf(sizes: number[], width: number, height: number): string[] {
  const part = (value: number, of: number) => `${((value / of) * 100).toFixed(2)}%`;
  return boxesOf(sizes, width, height).map((box) =>
    [
      part(box.top, height),
      part(width - box.left - box.width, width),
      part(height - box.top - box.height, height),
      part(box.left, width),
    ].join(' '),
  );
}
