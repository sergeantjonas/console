export const VIEWS = [
  { value: 'overview', text: 'Overview' },
  { value: 'timeline', text: 'Timeline' },
] as const;
export type ViewName = (typeof VIEWS)[number]['value'];

export const viewNameOf = (value: unknown): ViewName | null =>
  VIEWS.find((one) => one.value === value)?.value ?? null;

const KEY = 'console-view';

/** The view of the last time in this browser. A browser can refuse to keep anything. */
export function lastView(): ViewName | null {
  try {
    return viewNameOf(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function keepView(view: ViewName): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // The page works without it, and opens with Overview.
  }
}
