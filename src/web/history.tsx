import { useQuery } from '@tanstack/react-query';
import { en, size } from '@vyoh/server/dates';
import { from } from '@vyoh/server/query';
import { Bars } from '@vyoh/ui/bars';
import { NoAnswer } from '@vyoh/ui/no-answer';
import { Table } from '@vyoh/ui/table';
import { type ReactNode, useRef } from 'react';
import { type Fact, historySchema, type SignalName } from '../contract/history.ts';
import type { Sites } from '../contract/sites.ts';
import { moment } from './format.ts';
import type { JobView, Mark } from './model.ts';
import { type Copy, copiesIn, isGood, nightsOf } from './nights.ts';
import { Figure, Shape, Word } from './parts.tsx';

const TEXTS = {
  loading: 'Asking pulse…',
  failed: () => 'Its history did not come.',
  again: 'Try again',
};

/** Asks for the history of one signal, and draws it once it is there. */
function Past({ name, children }: { name: SignalName; children: (facts: Fact[]) => ReactNode }) {
  const query = useQuery({
    ...from('/api/history', historySchema, name),
    // Without any answer there is a button, and asking by itself would read out the error
    // every minute. With an older one there is none, so it has to go on.
    refetchInterval: ({ state }) =>
      state.status === 'error' && state.data === undefined ? false : 60_000,
    networkMode: 'always',
  });
  const place = useRef<HTMLDivElement>(null);
  return (
    <div ref={place} tabIndex={-1} className="min-w-0 outline-none">
      {query.data ? (
        children(query.data.facts)
      ) : (
        <NoAnswer query={query} texts={TEXTS} focus={place} />
      )}
    </div>
  );
}

export const Titled = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-2">
    <h3 className="text-muted-foreground">{title}</h3>
    {children}
  </div>
);

const NothingKept = () => <p className="text-muted-foreground">Nothing of it is kept.</p>;

const MOST_DEPLOYS = 10;
/** These are about the site of a version that was live already, and no deploys. */
const isAboutSite = ({ data }: Fact) => data.result === 'down' || data.result === 'back';

export const Deploys = ({ name, now }: { name: SignalName; now: Date }) => (
  <Past name={name}>
    {(all) => {
      const facts = all.filter((fact) => !isAboutSite(fact)).slice(0, MOST_DEPLOYS);
      if (facts.length === 0) return <NothingKept />;
      return (
        <Table label={`Last deploys of ${name.subject}`}>
          <thead>
            <tr>
              <th scope="col" className="ui-number">
                Deploy
              </th>
              <th scope="col">Commit</th>
              <th scope="col">When</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {facts.map(({ id, time, outcome, text, data }) => (
              <tr key={id}>
                <th scope="row" className="ui-number">
                  {String(data.deployNumber ?? '–')}
                </th>
                <td>
                  <Figure>{String(data.commit ?? '–').slice(0, 7)}</Figure>
                </td>
                <td className="whitespace-nowrap">{moment(time, now)}</td>
                <td>
                  {outcome === 'failed' ? (
                    <>
                      <Word status={{ mark: 'broken', word: String(data.result ?? 'failed') }} />
                      <span className="block min-w-40 break-words text-muted-foreground">
                        {text}
                      </span>
                    </>
                  ) : (
                    String(data.result ?? outcome)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      );
    }}
  </Past>
);

type OfNights = {
  gaps: Sites['gaps'];
  isLate: boolean;
  database?: string;
  nights?: number;
  now: Date;
};

export const Nights = ({ name, ...asked }: OfNights & { name: SignalName }) => (
  <Past name={name}>{(facts) => <NightBars facts={facts} {...asked} />}</Past>
);

export const NightBars = ({ facts, ...asked }: OfNights & { facts: Fact[] }) => (
  <Bars
    label={`The last ${asked.nights ?? 'seven'} nights${asked.database ? ` of ${asked.database}` : ''}`}
    className="max-w-md"
    bars={nightsOf(facts, asked)}
  />
);

export function JobHistory({
  job: { kind, isLate },
  name,
  gaps,
  now,
}: {
  job: JobView;
  name: SignalName;
  gaps: Sites['gaps'];
  now: Date;
}) {
  return (
    <Past name={name}>
      {(facts) => {
        const [newest] = facts;
        if (!newest) return <NothingKept />;
        if (kind === 'results') return <Results facts={facts} now={now} />;
        return (
          <div className="flex flex-col gap-4">
            {newest.text && <p className="break-words text-pretty">{newest.text}</p>}
            <div className="grid items-start gap-x-10 gap-y-5 md:grid-cols-2">
              {kind === 'nights' && (
                <NightBars facts={facts} gaps={gaps} isLate={isLate} now={now} />
              )}
              <Copies night={newest} now={now} />
            </div>
          </div>
        );
      }}
    </Past>
  );
}

function Copies({ night, now }: { night: Fact; now: Date }) {
  const copies = copiesIn(night);
  if (copies.length === 0) return null;
  const hasPlaces = copies.some(({ places }) => places.length > 0);
  const hasArrived = copies.some(({ arrivedAt }) => arrivedAt !== null);
  return (
    <Table label={`Databases on ${moment(night.time, now)}`}>
      <thead>
        <tr>
          <th scope="col">Database</th>
          <th scope="col" className="ui-number">
            Size
          </th>
          {hasPlaces && <th scope="col">Stored at</th>}
          {hasArrived && <th scope="col">Arrived</th>}
        </tr>
      </thead>
      <tbody>
        {copies.map((copy) => (
          <tr key={copy.name}>
            <th scope="row">{copy.name}</th>
            <td className="ui-number whitespace-nowrap">
              {copy.bytes === null ? '–' : size(copy.bytes, en)}
            </td>
            {hasPlaces && (
              <td>
                <Stored copy={copy} night={night} />
              </td>
            )}
            {hasArrived && (
              <td className="whitespace-nowrap">
                {copy.arrivedAt ? moment(copy.arrivedAt, now) : '–'}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function Stored({ copy, night }: { copy: Copy; night: Fact }) {
  const places = copy.places.join(', ');
  if (isGood(copy, night)) return places;
  const word = copy.isTested === false ? 'not tested' : places ? 'not everywhere' : 'nowhere';
  return (
    <>
      <Word status={{ mark: 'broken', word }} /> {places}
    </>
  );
}

const MOST_RESULTS = 10;
const MARKS: Record<Fact['outcome'], Mark> = { ok: 'fine', skipped: 'fine', failed: 'broken' };
const WORDS: Record<Fact['outcome'], string> = {
  ok: 'Fine',
  skipped: 'Skipped',
  failed: 'Failed',
};

const Results = ({ facts, now }: { facts: Fact[]; now: Date }) => (
  <ul
    // Safari takes the role away from a list without its dots.
    // biome-ignore lint/a11y/noRedundantRoles: see above.
    role="list"
    className="grid grid-cols-[0.625rem_auto_minmax(0,1fr)] gap-x-2.5 gap-y-1"
  >
    {facts.slice(0, MOST_RESULTS).map(({ id, time, outcome, text, data }) => {
      // As in its row: a restart that waits is no failure.
      const isWaiting = outcome === 'failed' && Boolean(data.waitsSince);
      const word = isWaiting ? 'Waits for too long' : WORDS[outcome];
      return (
        <li key={id} className="col-span-3 grid grid-cols-subgrid items-baseline">
          <Shape mark={isWaiting ? 'late' : MARKS[outcome]} className="size-2.5 self-center" />
          <Figure className="text-muted-foreground">{moment(time, now)}</Figure>
          <span className="break-words">
            {outcome === 'ok' ? word : `${word}: ${text}`}
            <Details data={data} at={moment(time, now)} now={now} />
          </span>
        </li>
      );
    })}
  </ul>
);

/** What some of them say beside their outcome. */
function Details({ data, at, now }: { data: Fact['data']; at: string; now: Date }) {
  const momentOf = (value: unknown) =>
    typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? moment(value, now) : null;
  const lastGood = momentOf(data.lastGood);
  const waitsSince = momentOf(data.waitsSince);
  const run = typeof data.run === 'string' && data.run.startsWith('https://github.com/');
  return (
    <span className="text-muted-foreground">
      {lastGood && `, the last good one ${lastGood}`}
      {waitsSince && `, one waits since ${waitsSince}`}
      {run && (
        <>
          ,{' '}
          <a
            className="underline underline-offset-2 pointer-coarse:inline-block pointer-coarse:py-3"
            href={String(data.run)}
          >
            its run<span className="sr-only"> of {at}</span>
          </a>
        </>
      )}
    </span>
  );
}
