import { Disclosure } from '@vyoh/ui/disclosure';
import { Lines } from '@vyoh/ui/lines';
import { useMemo, useState } from 'react';
import type { Run } from '../contract/numbers.ts';
import type { Sites } from '../contract/sites.ts';
import { moment } from './format.ts';
import { JobHistory } from './history.tsx';
import { LANE, LANE_BODY, LANE_OPENS, LANE_SIDE, LANE_TIME } from './lane.tsx';
import type { JobView } from './model.ts';
import { NOTHING, PERIODS, placeOf, runMarksOf, type Timeline } from './numbers.ts';
import { Figure, Shape, Word } from './parts.tsx';

export function Job({ job, gaps, now }: { job: JobView; gaps: Sites['gaps']; now: Date }) {
  const { title, status, result, at } = job;
  // Its history is asked only for who opens the row.
  const [isOpen, setOpen] = useState(false);
  return (
    <li>
      <Disclosure
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="[&>div]:pr-3.5 [&>div]:pl-[2.25rem] [&>summary]:px-3.5 sm:[&>div]:pr-4 sm:[&>div]:pl-[2.5rem] sm:[&>summary]:px-4"
        summary={
          <span className="grid min-w-0 flex-1 grid-cols-[0.75rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 md:grid-cols-[0.75rem_minmax(0,1.6fr)_minmax(0,1fr)_7rem]">
            <Shape mark={status.mark} className="size-3 self-center" />
            <span className="min-w-0 break-words">
              {title} <Word status={status} />
            </span>
            <span className="min-w-0 break-words text-muted-foreground max-md:col-start-2 max-md:row-start-2 max-md:empty:hidden">
              {result}
            </span>
            <Figure className="text-right text-muted-foreground max-md:col-start-3 max-md:row-start-1">
              {at ? moment(at, now) : 'never'}
            </Figure>
          </span>
        }
      >
        {isOpen && <Past job={job} gaps={gaps} now={now} />}
      </Disclosure>
    </li>
  );
}

const Past = ({ job, gaps, now }: { job: JobView; gaps: Sites['gaps']; now: Date }) =>
  job.name ? (
    <JobHistory job={job} name={job.name} gaps={gaps} now={now} />
  ) : (
    <p className="text-muted-foreground">Pulse has not heard it yet.</p>
  );

/** In Timeline: each time that it ran, as a dot below the slider. */
export function JobLane({
  job,
  runs,
  runsAt,
  areRunsAway,
  time,
  gaps,
  now,
}: {
  job: JobView;
  runs: Run[] | null;
  /** When pulse gave them. What ran after that is not known when it does not answer now. */
  runsAt: string | null;
  areRunsAway: boolean;
  time: Timeline;
  gaps: Sites['gaps'];
  now: Date;
}) {
  const { title, status, at, name } = job;
  const [isOpen, setOpen] = useState(false);
  const drawn = useDrawn(title, name, runs, areRunsAway ? (runsAt ?? 'never') : null, time);
  const isOld = status.mark === 'unknown';
  return (
    <li>
      <Disclosure
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className={LANE_OPENS}
        summary={
          <span className={LANE}>
            <Shape mark={status.mark} />
            <span className="min-w-0 break-words">
              {title}{' '}
              {status.mark === 'fine' ? (
                <span className="sr-only">Fine</span>
              ) : (
                <Word status={status} />
              )}
            </span>
            <Lines {...drawn} className={`runs h-5 ${LANE_TIME} ${isOld ? 'opacity-50' : ''}`} />
            <Figure className={`text-muted-foreground ${LANE_SIDE}`}>
              {at ? moment(at, now) : 'never'}
            </Figure>
          </span>
        }
      >
        <div className={LANE_BODY}>{isOpen && <Past job={job} gaps={gaps} now={now} />}</div>
      </Disclosure>
    </li>
  );
}

function useDrawn(
  title: string,
  name: JobView['name'],
  runs: Run[] | null,
  /** Until when they are known, or null for now. */
  until: string | null,
  time: Timeline,
) {
  // The name is new with every state, and says the same.
  const { source, type, subject } = name ?? {};
  return useMemo(() => {
    const marks =
      source !== undefined && type !== undefined && subject !== undefined
        ? runMarksOf(runs, { source, type, subject }, time)
        : [];
    const failed = marks.filter(({ state }) => state === 'danger').length;
    const waiting = marks.filter(({ state }) => state === 'warning').length;
    const count = marks.length === 1 ? 'ran once' : `ran ${marks.length} times`;
    const ran = [
      marks.length === 0 ? 'did not run' : count,
      ...(failed > 0 ? [`${failed} failed`] : []),
      ...(waiting > 0 ? [`${waiting} with a restart that waits for too long`] : []),
      ...(until && until !== 'never' ? [`not known since ${moment(until, new Date(0))}`] : []),
    ].join(', ');
    const isKnown = runs !== null && source !== undefined;
    const said = isKnown ? ran : 'not known';
    // Grey, as every time that nobody saw. It has no numbers, so the rest is no gap.
    const isLoading = runs === null && !until;
    const end = until ? Math.max(0, Math.ceil(placeOf(time, until))) : time.count;
    const first = isLoading ? time.count : isKnown && until !== 'never' ? end : 0;
    return {
      label: `${title}, ${PERIODS[time.period].words}: ${said}`,
      lines: [{ values: NOTHING[time.period] }] as const,
      max: 1,
      first,
      after: 1,
      marks,
    };
  }, [title, source, type, subject, runs, until, time]);
}
