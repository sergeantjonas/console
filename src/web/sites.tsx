import { Disclosure } from '@vyoh/ui/disclosure';
import { memo, useState } from 'react';
import { duration, moment } from './format.ts';
import type { SiteGroup, SiteView } from './model.ts';
import { Figure, Section, Shape, Word } from './parts.tsx';
import type { Reach, Strip } from './strip.ts';
import { Lasting } from './times.tsx';

const HOUR = 3_600_000;
const REACH = { day: 24 * HOUR, quarter: 90 * 24 * HOUR };
const HEIGHT = 16;
/** A shape beside each colour: low for fine, high for down, a dot for unknown. */
const HIGH = { up: 7, down: 16, none: 2 };
/** One that was down has no room beside it, or it is a pale line on most screens. */
const WIDE = { up: 3, down: 4, none: 3 };
const FILL = { up: 'fill-success/60', down: 'fill-destructive', none: 'fill-input' };

/** Drawn again only with a new answer, and not each time that an age changes. */
const StripOf = memo(function StripOf({
  strip,
  className = '',
}: {
  strip: Strip;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${strip.bars.length * 4} ${HEIGHT}`}
      preserveAspectRatio="none"
      className={`block h-4 w-full ${className}`}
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

export function Sites({ groups, now }: { groups: SiteGroup[] | null; now: Date }) {
  const [reach, setReach] = useState<Reach>('quarter');
  if (!groups || groups.length === 0) {
    return (
      <Section title="Sites">
        <p className="text-muted-foreground">
          {groups ? 'Pulse checks no site yet.' : 'Not known: there is no answer about them.'}
        </p>
      </Section>
    );
  }
  // The first has the most of our own, and the others together as many.
  const columns = [groups.slice(0, 1), groups.slice(1)];
  return (
    <Section
      title="Sites"
      side={
        <fieldset className="ui-mode-switch" aria-label="How far back">
          {(['quarter', 'day'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="reach"
                checked={value === reach}
                onChange={() => setReach(value)}
              />
              <span>{value === 'quarter' ? '90 days' : '24 hours'}</span>
            </label>
          ))}
        </fieldset>
      }
    >
      <div className="grid items-start gap-3 md:grid-cols-2">
        {columns.map((some, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two columns, always.
          <div key={at} className="flex min-w-0 flex-col gap-3">
            {some.map((group) => (
              <Group key={group.id} group={group} reach={reach} now={now} />
            ))}
          </div>
        ))}
      </div>
    </Section>
  );
}

function Group({
  group: { name, sites },
  reach,
  now,
}: {
  group: SiteGroup;
  reach: Reach;
  now: Date;
}) {
  const fine = sites.filter(({ status }) => status.mark === 'fine').length;
  const isKnown = sites.some(({ status }) => status.mark !== 'unknown');
  const count = fine === sites.length ? `all ${fine} fine` : `${fine} of ${sites.length} fine`;
  return (
    <section aria-label={name} className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-baseline justify-between border-b border-border px-3.5 py-2 sm:px-4">
        <h3 className="font-medium">{name}</h3>
        <span className="text-[0.8125rem] text-muted-foreground">
          {isKnown ? count : 'not known'}
        </span>
      </div>
      <ul className="divide-y divide-border">
        {sites.map((site) => (
          <li key={site.address}>
            <Site site={site} reach={reach} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Site({ site, reach, now }: { site: SiteView; reach: Reach; now: Date }) {
  const { address, status, since, lastCheck, reason, certificateUntil, outages, watchedFrom } =
    site;
  const strip = site.strips[reach];
  // One that is newer than what the strip shows says so.
  const isYoung = Date.parse(watchedFrom) > now.getTime() - REACH[reach] + HOUR;
  const span = isYoung
    ? `since ${moment(watchedFrom, now)}`
    : reach === 'day'
      ? 'in 24 hours'
      : 'in 90 days';
  const said = strip.times === 0 ? `never down ${span}` : `down ${times(strip.times)} ${span}`;
  return (
    <Disclosure
      className="[&>div]:pr-3.5 [&>div]:pl-[2.25rem] [&>summary]:px-3.5 sm:[&>div]:pr-4 sm:[&>div]:pl-[2.5rem] sm:[&>summary]:px-4"
      summary={
        <span className="grid min-w-0 flex-1 grid-cols-[0.625rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 sm:grid-cols-[0.625rem_minmax(0,11.5rem)_minmax(0,1fr)_3.5rem]">
          <Shape mark={status.mark} className="size-2.5" />
          <span className="truncate">
            {address.replace(/\.vyoh\.gg$/, '')}
            {address.endsWith('.vyoh.gg') && (
              <span className="text-muted-foreground">.vyoh.gg</span>
            )}
            {status.mark !== 'fine' && (
              <>
                {' '}
                <Word status={status} />
              </>
            )}
          </span>
          <StripOf
            strip={strip}
            className="col-span-2 col-start-2 row-start-2 sm:col-span-1 sm:col-start-3 sm:row-start-1"
          />
          <Figure className="text-right text-muted-foreground sm:col-start-4">
            {percent(strip.share)}
          </Figure>
          <span className="sr-only">
            {status.mark === 'fine' && 'Fine, '}
            {said}
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-2 text-muted-foreground">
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
            {outages.slice(0, 5).map(({ from, until }) => (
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
          <a
            className="text-foreground underline underline-offset-2 pointer-coarse:inline-block pointer-coarse:py-3"
            href={`https://${address}`}
          >
            Open {address}
          </a>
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
