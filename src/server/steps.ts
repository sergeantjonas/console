type Steps = { from: string; stepSeconds: number };
type Row = Record<string, unknown>;

/**
 * The rows with their lists moved to steps that begin at another moment. What falls off is
 * left out, and what is not there yet is null. So answers of different ages fit in one graph.
 */
export function moveTo<One extends Row>(rows: One[], { from, stepSeconds }: Steps, to: string) {
  const by = Math.round((Date.parse(to) - Date.parse(from)) / 1000 / stepSeconds);
  if (by === 0) return rows;
  return rows.map((row) => {
    const moved = Object.entries(row).map(([name, value]) => [
      name,
      Array.isArray(value) ? value.map((_, at) => value[at + by] ?? null) : value,
    ]);
    return Object.fromEntries(moved) as One;
  });
}

/** The newest of these moments. */
export const newestOf = (all: Steps[]) =>
  all
    .map(({ from }) => from)
    .toSorted()
    .at(-1);
