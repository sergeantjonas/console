import { RelativeTime } from '@vyoh/ui/relative-time';
import { duration, stepOf } from './format.ts';

/** How far the clock of this browser is behind that of the server, which can be a lot. */
let behindMs = 0;
export const setClockOfServer = (now: string) => {
  behindMs = Date.parse(now) - Date.now();
};

/** Such as "2 h 10 min", where the shared `ago` would say "2 hours ago". */
function lasting(at: string | Date, now: Date): { text: string; changesIn: number } {
  const ms = Math.max(0, now.getTime() + behindMs - new Date(at).getTime());
  const step = stepOf(ms);
  return { text: duration(ms), changesIn: step - (ms % step) };
}

/** For how long something is so. It stays true while the page is open. */
export const Lasting = ({ since, className = '' }: { since: string; className?: string }) => (
  <RelativeTime
    at={since}
    ago={lasting}
    className={`font-figures text-[0.8125rem] tabular-nums [word-spacing:-0.25em] ${className}`}
  />
);
