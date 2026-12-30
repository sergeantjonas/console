import { Disclosure } from '@vyoh/ui/disclosure';
import { Icon } from '@vyoh/ui/icon';
import { clapperboardIcon, globeIcon, type IconPath, plugIcon } from '@vyoh/ui/icons';
import { Lines } from '@vyoh/ui/lines';
import { memo, type ReactNode, useMemo, useState } from 'react';
import type { Graphs, Latest } from '../contract/numbers.ts';
import { duration, moment } from './format.ts';
import { At } from './graphs.tsx';
import { LANE, LANE_BODY, LANE_OPENS, LANE_SIDE, LANE_TIME, Lanes } from './lane.tsx';
import { type SiteGroup, type SiteView, worst } from './model.ts';
import {
  averageOf,
  averageOfEach,
  firstOf,
  highestOf,
  lastOf,
  NOTHING,
  PERIODS,
  placeOf,
  type Timeline,
} from './numbers.ts';
import { Figure, OutLink, Shape, Word } from './parts.tsx';
import type { Strip } from './strip.ts';
import { Lasting } from './times.tsx';

const HOUR = 3_600_000;
const QUARTER = 90 * 24 * HOUR;
/** Most sites answer within it. One that does not gets its own highest. */
const MOST_MS = 400;
const inMs = (value: number) => `${Math.round(value)} ms`;
const HEIGHT = 16;
/** A shape beside each colour: low for fine, high for down, a dot for unknown. */
const HIGH = { up: 7, down: 16, none: 2 };
/** One that was down has no room beside it, or it is a pale line on most screens. */
const WIDE = { up: 3, down: 4, none: 3 };
const FILL = { up: 'fill-success/60', down: 'fill-destructive', none: 'fill-input' };

/** Its 90 days, each as a bar. Drawn again only with a new answer. */
const StripOf = memo(function StripOf({ strip }: { strip: Strip }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${strip.bars.length * 4} ${HEIGHT}`}
      preserveAspectRatio="none"
      className="block h-4 w-full"
    >
      {(['none', 'up', 'down'] as const).map((kind) => (
        <path
          key={kind}
          className={FILL[kind]}
          d={strip.bars
            .map((bar, at) =>
              bar === kind
                ? `M${at * 4} ${HEIGHT}v-${HIGH[kind]}h${WIDE[kind]}v${HIGH[kind]}z`
                : '',
            )
            .join('')}
        />
      ))}
    </svg>
  );
});

const SINCE = { fine: 'Fine', broken: 'Down', late: 'Late', unknown: 'Unknown' };

const percent = (share: number | null) =>
  share === null
    ? '–'
    : share === 1
      ? '100%'
      : // Never rounded up to all of it.
        `${(Math.floor(share * 10_000) / 100).toFixed(share > 0.9 ? 2 : 1)}%`;

const times = (count: number) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`);

type OfGraphs = {
  graphs: Graphs | null;
  latest: Latest | null;
  time: Timeline;
  now: Date;
};

export function Sites({
  groups,
  backups,
  ...rest
}: OfGraphs & { groups: SiteGroup[] | null; backups: ReactNode }) {
  // The media are as many as our own sites and the services together, but for the backups.
  const columns = groups ? [groups.slice(0, 2), groups.slice(2)] : [[], []];
  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      {columns.map((some, at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two columns, always.
        <div key={at} className="flex min-w-0 flex-col gap-3">
          {some.map((group) => (
            <Group key={group.id} group={group} {...rest} />
          ))}
          {at === 0 && (!groups || groups.length === 0) && <NoSites areKnown={groups !== null} />}
          {at === 1 && backups}
        </div>
      ))}
    </div>
  );
}

const NoSites = ({ areKnown }: { areKnown: boolean }) => (
  <p className="text-muted-foreground">
    {areKnown
      ? 'Pulse checks no site yet.'
      : 'The sites are not known: there is no answer about them.'}
  </p>
);

/** By the `id` that pulse gives a group. One that is not here gets none. */
const KINDS = new Map<string, IconPath>([
  ['sites', globeIcon],
  ['services', plugIcon],
  ['media', clapperboardIcon],
]);

function Group({
  group: { id, name, sites },
  graphs,
  latest,
  time,
  now,
}: OfGraphs & { group: SiteGroup }) {
  const kind = KINDS.get(id);
  return (
    <section aria-label={name} className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-baseline justify-between border-b border-border px-3.5 py-2 sm:px-4">
        <h3 className="font-medium">
          {kind && <Icon of={kind} className="mr-1.5 text-muted-foreground" />}
          {name}
        </h3>
        <span className="text-[0.8125rem] text-muted-foreground">{countOf(sites)}</span>
      </div>
      <ul className="divide-y divide-border">
        {sites.map((site) => (
          <li key={site.address}>
            <Site
              site={site}
              numbers={graphs?.sites.find(({ address }) => address === site.address)}
              answerMs={
                latest?.sites.find(({ address }) => address === site.address)?.answerMs ?? null
              }
              time={time}
              now={now}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function countOf(sites: SiteView[]): string {
  if (sites.every(({ status }) => status.mark === 'unknown')) return 'not known';
  const fine = sites.filter(({ status }) => status.mark === 'fine').length;
  return fine === sites.length ? `all ${fine} fine` : `${fine} of ${sites.length} fine`;
}

/** In Timeline: a row for each group, and its sites in it. */
export function SiteLanes({ groups, ...rest }: OfGraphs & { groups: SiteGroup[] | null }) {
  if (!groups || groups.length === 0) return <NoSites areKnown={groups !== null} />;
  return (
    <Lanes>
      {groups.map((group) => (
        <GroupLane key={group.id} group={group} {...rest} />
      ))}
    </Lanes>
  );
}

function GroupLane({ group, graphs, latest, time, now }: OfGraphs & { group: SiteGroup }) {
  const { id, name, sites } = group;
  // Its sites are drawn only for who opens it.
  const [isOpen, setOpen] = useState(false);
  const drawn = useDrawnOfGroup(group, graphs, time);
  const kind = KINDS.get(id);
  const mark = worst(sites.map(({ status }) => status))?.mark ?? 'unknown';
  const isOld = sites.every(({ status }) => status.mark === 'unknown');
  // One that is down gave its last answer before that.
  const answers = sites
    .filter(({ status }) => status.mark !== 'broken')
    .map(({ address }) => latest?.sites.find((one) => one.address === address)?.answerMs ?? null);
  const falls = drawn.spans.length;
  return (
    <li>
      <Disclosure
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="[&>div]:p-0 [&>summary]:px-2"
        summary={
          <span className={LANE}>
            <Shape mark={mark} />
            <span className="min-w-0">
              {kind && <Icon of={kind} className="mr-1.5 text-muted-foreground" />}
              {name} <span className="inline-block text-muted-foreground">{countOf(sites)}</span>
            </span>
            <Lines {...drawn} className={`h-9 ${LANE_TIME} ${isOld ? 'opacity-50' : ''}`} />
            <span className={LANE_SIDE}>
              <Figure className={isOld ? 'text-muted-foreground' : ''}>
                <At values={drawn.lines[0].values} now={averageOf(answers)} say={inMs} />
              </Figure>
              <span className="block text-xs text-muted-foreground">
                {falls > 0 ? `down ${times(falls)}` : !isOld && 'never down'}
              </span>
            </span>
          </span>
        }
      >
        {isOpen && (
          <ul aria-label={name} className="pb-2">
            {sites.map((site) => (
              <li key={site.address}>
                <Site
                  site={site}
                  numbers={graphs?.sites.find(({ address }) => address === site.address)}
                  answerMs={
                    latest?.sites.find(({ address }) => address === site.address)?.answerMs ?? null
                  }
                  time={time}
                  now={now}
                  isLane
                />
              </li>
            ))}
          </ul>
        )}
      </Disclosure>
    </li>
  );
}

/** The outages as they stand in a graph, the ones from before it left out. */
const spansOf = (outages: SiteView['outages'], time: Timeline, whose = '') =>
  outages
    .filter(({ until }) => !until || Date.parse(until) > time.from)
    .map(({ from, until }) => ({
      from: placeOf(time, from),
      until: until ? placeOf(time, until) : time.count + 1,
      text: `${whose}${
        until
          ? `Down for ${duration(Date.parse(until) - Date.parse(from))}, ${moment(from, new Date(0))}`
          : `Down since ${moment(from, new Date(0))}`
      }`,
    }));

/** What its sites answer on average, and every outage of one of them. */
function useDrawnOfGroup({ name, sites }: SiteGroup, graphs: Graphs | null, time: Timeline) {
  // The list is new with every state, so only what is in it may draw the graph again.
  const told = JSON.stringify(sites.map(({ address, outages }) => ({ address, outages })));
  return useMemo(() => {
    const its: Pick<SiteView, 'address' | 'outages'>[] = JSON.parse(told);
    const all = its.flatMap(
      ({ address }) => graphs?.sites.find((one) => one.address === address) ?? [],
    );
    const values = averageOfEach(
      all.map(({ answerMs }) => answerMs),
      time.count,
    );
    const [last, top] = [lastOf(values), highestOf(values)];
    const spans = its.flatMap(({ address, outages }) => spansOf(outages, time, `${address}: `));
    const text =
      last === null || top === null ? 'no numbers' : `${inMs(last)}, highest ${inMs(top)}`;
    const fell = spans.length === 0 ? 'never down' : `down ${times(spans.length)}`;
    return {
      label: `Average answer time of ${name}, ${PERIODS[time.period].words}: ${text}, ${fell}`,
      lines: [{ values }] as const,
      max: Math.max(MOST_MS, top ?? 0),
      first: firstOf(time, all.flatMap(({ since }) => since ?? []).toSorted()[0]),
      after: 1,
      spans,
    };
  }, [name, told, graphs, time]);
}

/** What the graph of a site gets, made again only for other numbers and outages. */
function useDrawn(
  address: string,
  outages: SiteView['outages'],
  numbers: Graphs['sites'][number] | undefined,
  time: Timeline,
) {
  return useMemo(() => {
    const values = numbers?.answerMs ?? NOTHING[time.period];
    const [last, top] = [lastOf(values), highestOf(values)];
    const spans = spansOf(outages, time);
    const text =
      last === null || top === null ? 'no numbers' : `${inMs(last)}, highest ${inMs(top)}`;
    const fell = spans.length === 0 ? 'never down' : `down ${times(spans.length)}`;
    return {
      label: `Answer time of ${address}, ${PERIODS[time.period].words}: ${text}, ${fell}`,
      lines: [{ values }] as const,
      max: Math.max(MOST_MS, top ?? 0),
      first: firstOf(time, numbers?.since),
      after: 1,
      spans,
    };
  }, [address, outages, numbers, time]);
}

function Site({
  site,
  numbers,
  answerMs,
  time,
  now,
  isLane = false,
}: {
  site: SiteView;
  numbers: Graphs['sites'][number] | undefined;
  answerMs: number | null;
  time: Timeline;
  now: Date;
  isLane?: boolean;
}) {
  const {
    address,
    status,
    since,
    lastCheck,
    reason,
    certificateUntil,
    outages,
    watchedFrom,
    strip,
  } = site;
  const drawn = useDrawn(address, outages, numbers, time);
  // One that is newer than what the strip shows says so.
  const isYoung = Date.parse(watchedFrom) > now.getTime() - QUARTER + HOUR;
  const span = isYoung ? `since ${moment(watchedFrom, now)}` : 'in 90 days';
  const said = strip.times === 0 ? `never down ${span}` : `down ${times(strip.times)} ${span}`;
  const isOld = status.mark === 'unknown';
  return (
    <Disclosure
      className={
        isLane
          ? LANE_OPENS
          : '[&>div]:pr-3.5 [&>div]:pl-[2.25rem] [&>summary]:px-3.5 sm:[&>div]:pr-4 sm:[&>div]:pl-[2.5rem] sm:[&>summary]:px-4'
      }
      summary={
        <span
          className={
            isLane
              ? LANE
              : 'grid min-w-0 flex-1 grid-cols-[0.625rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 sm:grid-cols-[0.625rem_minmax(0,1fr)_minmax(0,1fr)_4rem]'
          }
        >
          <Shape mark={status.mark} className="size-2.5" />
          <span className="truncate">
            {address.replace(/\.vyoh\.gg$/, '')}
            {address.endsWith('.vyoh.gg') && (
              <span className="text-muted-foreground">.vyoh.gg</span>
            )}{' '}
            {status.mark === 'fine' ? (
              <span className="sr-only">Fine</span>
            ) : (
              <Word status={status} />
            )}
          </span>
          <Lines
            {...drawn}
            className={`h-6 ${isLane ? LANE_TIME : 'max-sm:col-span-2 max-sm:col-start-2 max-sm:row-start-2'} ${isOld ? 'opacity-50' : ''}`}
          />
          <Figure
            className={`whitespace-nowrap ${isLane ? LANE_SIDE : 'text-right max-sm:col-start-3 max-sm:row-start-1'} ${isOld ? 'text-muted-foreground' : ''}`}
          >
            <At
              values={drawn.lines[0].values}
              now={status.mark === 'broken' ? null : answerMs}
              say={inMs}
            />
          </Figure>
        </span>
      }
    >
      <div className={`flex flex-col gap-2 text-muted-foreground ${isLane ? LANE_BODY : ''}`}>
        <div>
          <StripOf strip={strip} />
          <p className="mt-1 flex justify-between gap-x-4 text-xs">
            <span>{said}</span>
            <Figure>{percent(strip.share)}</Figure>
          </p>
        </div>
        <p>
          <span className="text-foreground">
            {lastCheck
              ? `Not known since ${moment(lastCheck, now)}`
              : `${SINCE[status.mark]} since ${moment(since, now)}`}
          </span>
          {reason && `: ${reason}`}
          {strip.downMs > 0 &&
            `. Down ${times(strip.times)} ${span}, ${duration(strip.downMs)} together`}
          .
        </p>
        {outages.length > 0 ? (
          <ul className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
            {outages
              .slice(-5)
              .toReversed()
              .map(({ from, until }) => (
                <li key={from} className="col-span-2 grid grid-cols-subgrid">
                  <Figure>{moment(from, now)}</Figure>
                  <span>
                    {until || lastCheck ? (
                      <>
                        {until ? 'for ' : 'until the last check, '}
                        <Figure>
                          {duration(Date.parse(until ?? lastCheck ?? from) - Date.parse(from))}
                        </Figure>
                      </>
                    ) : (
                      <>
                        until now, <Lasting since={from} />
                      </>
                    )}
                  </span>
                </li>
              ))}
            {outages.length > 5 && <li className="col-span-2">and {outages.length - 5} more</li>}
          </ul>
        ) : (
          <p>Pulse has seen no outage since {moment(watchedFrom, now)}.</p>
        )}
        <p className="flex flex-wrap gap-x-4">
          <span className="text-foreground">
            <OutLink href={`https://${address}`}>{`Open ${address}`}</OutLink>
          </span>
          {certificateUntil && (
            <span className="pointer-coarse:py-3">
              Certificate until {moment(certificateUntil, now)}
            </span>
          )}
        </p>
      </div>
    </Disclosure>
  );
}
