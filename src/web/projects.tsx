import { duration, moment } from './format.ts';
import type { ProjectView } from './model.ts';
import { Containers, Figure, Shape, Word } from './parts.tsx';

const short = (commit: string) => commit.slice(0, 7);

export function Project({ project, now }: { project: ProjectView; now: Date }) {
  const { name, address, server, status, live, wanted, heldSince, containers } = project;
  const isOld = status.mark === 'unknown';
  return (
    <li className="grid gap-x-6 gap-y-2.5 px-3.5 py-3 sm:px-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.35fr)]">
      <div className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-x-2.5">
        <Shape mark={status.mark} className="mt-1 size-3" />
        <div className="min-w-0">
          <h3 className="inline font-medium break-words">{name}</h3> <Word status={status} />
          <p className="break-words text-[0.8125rem] text-muted-foreground">
            {address && (
              <a
                className="underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:-my-3.5 pointer-coarse:inline-block pointer-coarse:max-w-full pointer-coarse:py-3.5"
                href={`https://${address}`}
              >
                {address}
              </a>
            )}
            {` on ${server}`}
          </p>
        </div>
      </div>
      <dl className="ml-[1.375rem] grid grid-cols-[3.25rem_minmax(0,1fr)] content-start gap-x-2 gap-y-0.5 md:ml-0">
        <dt className="text-muted-foreground">Live</dt>
        <dd className={isOld ? 'text-muted-foreground' : ''}>
          {live ? (
            <>
              <Figure>
                {live.deployNumber}{' '}
                <span className="text-muted-foreground">{short(live.commit)}</span>
              </Figure>
              {live.since && (
                <span className="text-muted-foreground">
                  {' '}
                  for <Figure>{duration(now.getTime() - Date.parse(live.since))}</Figure>
                </span>
              )}
            </>
          ) : (
            'nothing yet'
          )}
        </dd>
        {wanted && (
          <>
            <dt className="text-muted-foreground">Wanted</dt>
            <dd>
              <Figure>
                {wanted.deployNumber}{' '}
                <span className="text-muted-foreground">{short(wanted.commit)}</span>
              </Figure>
            </dd>
          </>
        )}
        {heldSince && (
          <>
            <dt className="text-muted-foreground">Held</dt>
            <dd>
              since <Figure>{moment(heldSince, now)}</Figure>
              <span className="block text-[0.8125rem] text-muted-foreground">
                Set by going back by hand. New merges wait.
              </span>
            </dd>
          </>
        )}
      </dl>
      <div className="ml-[1.375rem] md:ml-0">
        <Containers containers={containers} isOld={isOld} />
      </div>
    </li>
  );
}
