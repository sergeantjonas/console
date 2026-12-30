import { Button } from '@vyoh/ui/button';
import { Choice } from '@vyoh/ui/choice';
import { MomentSlider, useKeptMoment, useMoment } from '@vyoh/ui/moment';
import { type MouseEvent, type RefObject, useRef } from 'react';
import type { Period } from '../contract/numbers.ts';
import { Axis } from './graphs.tsx';
import { Ruler } from './lane.tsx';
import { sayStep, type Timeline } from './numbers.ts';

const OPTIONS = [
  { value: 'day', text: 'Day' },
  { value: 'week', text: 'Week' },
  { value: 'month', text: 'Month' },
] as const;

/** Which time the graphs show, and the moment that they share. It stays in view. */
export function Clock({
  time,
  period,
  onPeriod,
  isEmpty,
  note,
  hasLanes = false,
}: {
  time: Timeline;
  /** The one that was chosen. Its numbers can still be on their way. */
  period: Period;
  onPeriod: (period: Period) => void;
  /** Without a number there is no moment to choose. */
  isEmpty: boolean;
  note: string | null;
  /** In Timeline the slider stands above the time of the rows, and not above their names. */
  hasLanes?: boolean;
}) {
  const slider = useRef<HTMLInputElement>(null);
  const ruler = (
    <>
      <MomentSlider
        ref={slider}
        aria-label="Moment on every graph"
        say={(step) => (step === null ? 'Now' : sayStep(time, step))}
        disabled={isEmpty}
      />
      <Axis time={time} />
    </>
  );
  return (
    <div className="clock sticky top-0 z-10 -mb-3 bg-background py-2">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 max-sm:min-h-24 max-sm:content-end">
        <span className="flex items-center gap-3">
          <Shown time={time} />
          <BackToNow slider={slider} />
        </span>
        <Choice label="How far back" options={OPTIONS} value={period} onChange={onPeriod} />
      </div>
      {hasLanes ? <Ruler>{ruler}</Ruler> : ruler}
      {note && <p className="pt-1 text-muted-foreground">{note}</p>}
    </div>
  );
}

/** The slider says it to a screen reader. */
function Shown({ time }: { time: Timeline }) {
  const step = useMoment();
  return (
    <span
      aria-hidden="true"
      className="font-figures tabular-nums [word-spacing:-0.25em] sm:text-base"
    >
      {step === null ? 'Now' : sayStep(time, step)}
    </span>
  );
}

function BackToNow({ slider }: { slider: RefObject<HTMLInputElement | null> }) {
  const [kept, keep] = useKeptMoment();
  const back = (event: MouseEvent<HTMLButtonElement>) => {
    keep(null);
    // This button goes, so someone with a keyboard needs another place.
    if (event.currentTarget.matches(':focus-visible')) slider.current?.focus();
  };
  return (
    <Button variant="outline" hidden={kept === null} onClick={back}>
      Back to now
    </Button>
  );
}
