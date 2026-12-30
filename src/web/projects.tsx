import { Disclosure } from '@vyoh/ui/disclosure';
import { Lines } from '@vyoh/ui/lines';
import { useMemo, useState } from 'react';
import type { Graphs, Latest, Run } from '../contract/numbers.ts';
import type { Sites } from '../contract/sites.ts';
import { bytes, moment, percent } from './format.ts';
import { At } from './graphs.tsx';
import { Deploys, Nights, Titled } from './history.tsx';
import { LANE, LANE_BODY, LANE_OPENS, LANE_SIDE, LANE_TIME } from './lane.tsx';
import type { ContainerView, ProjectView } from './model.ts';
import {
  firstOf,
  highestOf,
  lastOf,
  marksOf,
  NOTHING,
  PERIODS,
  type Timeline,
  type Values,
} from './numbers.ts';
import { Containers, Figure, OutLink, Shape, Word } from './parts.tsx';
import { Lasting } from './times.tsx';

const short = (commit: string) => commit.slice(0, 7);
const size = (value: number) => bytes(value).join(' ');

const ROW =
  '[&>div]:pr-3.5 [&>div]:pl-[2.25rem] [&>summary]:px-3.5 [&>summary]:py-2 sm:[&>div]:pr-4 sm:[&>div]:pl-[2.5rem] sm:[&>summary]:px-4';

export function Project({
  project,
  numbers,
  latest,
  runs,
  areRunsAway,
  time,
  gaps,
  now,
  isLane = false,
}: {
  project: ProjectView;
  numbers: Graphs['projects'][number] | undefined;
  latest: Latest['projects'][number] | undefined;
  runs: Run[] | null;
  /** Newer deploys are then not known, so nothing says how many there were. */
  areRunsAway: boolean;
  time: Timeline;
  gaps: Sites['gaps'];
  now: Date;
  /** In Timeline its graph stands below the slider. */
  isLane?: boolean;
}) {
  // The history is asked only for who opens the row.
  const [isOpen, setOpen] = useState(false);
  const { name, address, server, status, live, wanted, heldSince, containers, site } = project;
  const isOld = status.mark === 'unknown';
  const { used, limit, whole } = memoryOf(containers);
  const { memory, processor } = useDrawn(project, numbers, runs, areRunsAway, limit, time);
  const processorNow = (
    <At
      values={numbers?.processor ?? NOTHING[time.period]}
      now={latest?.processor ?? null}
      say={percent}
    />
  );
  // Fine goes without saying, and so does unknown when the whole row is.
  const siteMark = site === null ? null : site === 'unknown' ? 'unknown' : site.status.mark;
  const saysSite = siteMark !== 'fine' && !(isOld && siteMark === 'unknown');
  const pale = isOld ? 'opacity-50' : '';
  return (
    <li>
      <Disclosure
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className={isLane ? LANE_OPENS : ROW}
        summary={
          <span
            className={
              isLane
                ? LANE
                : 'grid min-w-0 flex-1 grid-cols-[0.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 md:grid-cols-[0.75rem_minmax(0,17rem)_minmax(0,1fr)_6rem] md:gap-x-4'
            }
          >
            <Shape mark={status.mark} className="mt-1 size-3 self-start" />
            <span className="min-w-0 break-words">
              <span className="font-medium">{name}</span> <Word status={status} />
              <span className="block text-muted-foreground">
                {live ? <Figure>{live.deployNumber}</Figure> : 'nothing live yet'}
                {live?.since && (
                  <>
                    {' '}
                    live for <Lasting since={live.since} />
                  </>
                )}
                , on {server}
              </span>
              {saysSite && (
                <span className="block text-muted-foreground">
                  <SiteState site={site} />
                </span>
              )}
              {wanted && (
                <span className="block">
                  <Figure>{wanted.deployNumber}</Figure>
                  <span className="text-muted-foreground"> is wanted</span>
                </span>
              )}
              {heldSince && (
                <span className="block text-muted-foreground">
                  held since <Figure>{moment(heldSince, now)}</Figure>
                </span>
              )}
            </span>
            <Lines
              {...memory}
              className={`h-9 ${isLane ? LANE_TIME : 'max-md:col-span-2 max-md:col-start-2 max-md:row-start-2'} ${pale}`}
            />
            <span className={LANE_SIDE}>
              <Figure className={isOld ? 'text-muted-foreground' : ''}>
                <At
                  values={numbers?.memoryUsedBytes ?? NOTHING[time.period]}
                  now={used}
                  say={size}
                />
              </Figure>
              <span className="block text-xs text-muted-foreground">
                {used === null ? 'no number' : whole !== null && `of ${size(whole)}`}
              </span>
            </span>
          </span>
        }
      >
        {isOpen && isLane && (
          <div className={`mb-4 ${LANE}`}>
            <span className="min-w-0 text-muted-foreground max-md:col-span-2 md:col-start-2">
              Processor, of all of {server}
            </span>
            <Lines {...processor} className={`${LANE_TIME} ${pale}`} />
            <Figure className={`${LANE_SIDE} ${isOld ? 'text-muted-foreground' : ''}`}>
              {processorNow}
            </Figure>
          </div>
        )}
        {isOpen && !isLane && (
          <div className="mb-5 max-w-3xl">
            <p className="mb-1 flex justify-between gap-2">
              <span className="text-muted-foreground">Processor, of all of {server}</span>
              <Figure className={isOld ? 'text-muted-foreground' : ''}>{processorNow}</Figure>
            </p>
            <Lines {...processor} className={pale} />
          </div>
        )}
        <div
          className={`grid items-start gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] ${isLane ? LANE_BODY : ''}`}
        >
          {project.deploys ? (
            <Titled title={`Last deploys of ${name}`}>
              {isOpen && <Deploys name={project.deploys} now={now} />}
            </Titled>
          ) : (
            <p className="text-muted-foreground">Pulse has heard of no deploy.</p>
          )}
          <div className="flex min-w-0 flex-col gap-5">
            <Titled title={`Containers of ${name} on ${server}`}>
              <Containers containers={containers} isOld={isOld} hasKinds />
            </Titled>
            {project.nights && (
              <Titled title={`Backups of ${name}`}>
                {isOpen && <Nights {...project.nights} database={name} gaps={gaps} now={now} />}
              </Titled>
            )}
            {heldSince && (
              <p className="text-muted-foreground">
                Held since {moment(heldSince, now)}, by going back by hand. New merges wait.
              </p>
            )}
            <p className="flex flex-wrap items-baseline gap-x-4">
              {address && <OutLink href={`https://${address}`}>{`Open ${address}`}</OutLink>}
              <OutLink
                href={`https://logs.vyoh.gg/d/projects?${new URLSearchParams({ 'var-server': server, 'var-project': name })}`}
              >
                {`${name} in Grafana`}
              </OutLink>
              {live && (
                <span className="text-muted-foreground">
                  <Figure>{short(live.commit)}</Figure> is live
                </span>
              )}
            </p>
          </div>
        </div>
      </Disclosure>
    </li>
  );
}

/** Of all its containers together, as far as they have a number. */
function memoryOf(containers: ContainerView[]) {
  const numbers = containers.flatMap(({ memory }) => memory ?? []);
  const limits = containers.flatMap(({ limit }) => limit ?? []);
  const sum = (some: number[]) => some.reduce((all, one) => all + one, 0);
  const isEach = (some: number[]) => some.length > 0 && some.length === containers.length;
  const limit = isEach(limits) ? sum(limits) : null;
  return {
    used: numbers.length > 0 ? sum(numbers) : null,
    limit,
    /** Without a number of one of them, what is used is no part of the whole. */
    whole: isEach(numbers) ? limit : null,
  };
}

/** What both graphs get, made again only for other numbers and deploys. */
function useDrawn(
  { name, server }: ProjectView,
  numbers: Graphs['projects'][number] | undefined,
  runs: Run[] | null,
  areRunsAway: boolean,
  limit: number | null,
  time: Timeline,
) {
  const hasRuns = runs !== null && !areRunsAway;
  const marks = useMemo(() => marksOf(runs, server, name, time), [runs, server, name, time]);
  return useMemo(() => {
    const nothing = NOTHING[time.period];
    const count = marks.length === 1 ? ', one deploy' : `, ${marks.length || 'no'} deploys`;
    const deploys = hasRuns ? count : '';
    const graph = (
      what: string,
      values: Values,
      highest: Values,
      max: number | null,
      say: (value: number) => string,
    ) => {
      const last = lastOf(values);
      const top = highestOf(values, highest);
      const text =
        last === null || top === null ? 'no numbers' : `${say(last)}, highest ${say(top)}`;
      return {
        label: `${what} of ${name}, ${PERIODS[time.period].words}: ${text}${deploys}`,
        lines: [{ values, highest }] as const,
        max: max ?? top ?? 1,
        first: firstOf(time, numbers?.since),
        after: 1,
        marks,
      };
    };
    return {
      memory: graph(
        'Memory',
        numbers?.memoryUsedBytes ?? nothing,
        numbers?.memoryUsedBytesHighest ?? nothing,
        limit,
        (value) => (limit === null ? size(value) : `${size(value)} of ${size(limit)}`),
      ),
      processor: graph(
        'Processor',
        numbers?.processor ?? nothing,
        numbers?.processorHighest ?? nothing,
        1,
        percent,
      ),
    };
  }, [name, numbers, marks, hasRuns, limit, time]);
}

function SiteState({ site }: { site: ProjectView['site'] }) {
  if (site === null) return 'site not checked';
  if (site === 'unknown' || site.status.mark === 'unknown') return 'site unknown';
  if (site.status.mark === 'fine') return 'site answers';
  return (
    <>
      <Word status={{ mark: 'broken', word: 'site down' }} /> for <Lasting since={site.since} />
    </>
  );
}
