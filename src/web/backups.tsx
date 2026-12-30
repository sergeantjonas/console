import { en, size } from '@vyoh/server/dates';
import { Icon } from '@vyoh/ui/icon';
import { databaseBackupIcon } from '@vyoh/ui/icons';
import type { Fact } from '../contract/history.ts';
import type { Run } from '../contract/numbers.ts';
import type { Sites } from '../contract/sites.ts';
import { moment } from './format.ts';
import { NightBars } from './history.tsx';
import type { JobView } from './model.ts';
import { bytesOf, copiesIn } from './nights.ts';
import { Figure, Shape, Word } from './parts.tsx';
import { BACKUPS } from './words.ts';

const NIGHTS = 14;

/** In the form of the history of a row, which has the same nights. */
const factOf = ({ time, outcome, text, databases }: Run): Fact => ({
  id: time,
  time,
  outcome,
  text,
  data: databases ? { databases } : {},
});

type OfNights = {
  jobs: JobView[];
  runs: Run[] | null;
  /** When pulse gave the runs. A night after that is not known, and not missing. */
  answeredAt: string | null;
  gaps: Sites['gaps'];
  now: Date;
};

export const nightlyOf = (jobs: JobView[]) => jobs.filter(({ name }) => name?.type === BACKUPS);

/** The nights of each server. What was in each, and where it went, is in its row under "Jobs". */
export function Backups({ isAway, ...rest }: OfNights & { isAway: boolean }) {
  const { jobs, answeredAt, now } = rest;
  if (nightlyOf(jobs).length === 0) return null;
  return (
    <section
      aria-label="Backups"
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="flex items-baseline justify-between border-b border-border px-3.5 py-2 sm:px-4">
        <h3 className="font-medium">
          <Icon of={databaseBackupIcon} className="mr-1.5 text-muted-foreground" />
          Backups
        </h3>
        <span className="text-[0.8125rem] text-muted-foreground">
          {isAway && answeredAt ? `as of ${moment(answeredAt, now)}` : `the last ${NIGHTS} nights`}
        </span>
      </div>
      <div className="grid gap-5 px-3.5 py-3 sm:grid-cols-2 sm:px-4">
        <NightsOfEach {...rest} />
      </div>
    </section>
  );
}

/** One for each server, with only its name when a heading says what they are. */
export const NightsOfEach = ({
  jobs,
  runs,
  answeredAt,
  gaps,
  now,
  isAlone = false,
}: OfNights & { isAlone?: boolean }) =>
  nightlyOf(jobs).map(({ key, name, title, status, isLate }) => {
    const facts = (runs ?? [])
      .filter(
        ({ source, type, subject }) =>
          source === name?.source && type === BACKUPS && subject === name.subject,
      )
      .map(factOf);
    const [newest] = facts;
    return (
      <div key={key} className="min-w-0">
        <p className="mb-1.5 flex flex-wrap items-center gap-x-2">
          <Shape mark={status.mark} className="size-2.5" />
          <span>{isAlone ? title : name?.subject}</span>
          {status.mark !== 'fine' && <Word status={status} />}
          {newest && (
            <span className="ml-auto text-muted-foreground">
              {newest.outcome === 'ok' && (
                <>
                  <Figure className="text-foreground">{size(bytesOf(copiesIn(newest)), en)}</Figure>
                  ,{' '}
                </>
              )}
              <Figure>{moment(newest.time, now)}</Figure>
            </span>
          )}
        </p>
        {runs ? (
          <NightBars
            facts={facts}
            gaps={gaps}
            isLate={isLate}
            nights={NIGHTS}
            now={new Date(answeredAt ?? now)}
          />
        ) : (
          <p className="text-muted-foreground">Its nights did not come.</p>
        )}
      </div>
    );
  });
