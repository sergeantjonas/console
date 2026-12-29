import { Bar } from '@vyoh/ui/bars';
import { Disclosure } from '@vyoh/ui/disclosure';
import { useState } from 'react';
import type { Sites } from '../contract/sites.ts';
import { bytes, moment } from './format.ts';
import { Deploys, Nights, Titled } from './history.tsx';
import type { ContainerView, ProjectView } from './model.ts';
import { Containers, Figure, Shape, Word } from './parts.tsx';
import { Lasting } from './times.tsx';

const short = (commit: string) => commit.slice(0, 7);

export function Project({
  project,
  gaps,
  now,
}: {
  project: ProjectView;
  gaps: Sites['gaps'];
  now: Date;
}) {
  // The history is asked only for who opens the row.
  const [isOpen, setOpen] = useState(false);
  const { name, address, server, status, live, wanted, heldSince, containers, site } = project;
  const isOld = status.mark === 'unknown';
  return (
    <li>
      <Disclosure
        onToggle={(event) => setOpen(event.currentTarget.open)}
        className="[&>div]:pr-3.5 [&>div]:pl-[2.25rem] [&>summary]:px-3.5 [&>summary]:py-2 sm:[&>div]:pr-4 sm:[&>div]:pl-[2.5rem] sm:[&>summary]:px-4"
        summary={
          <span className="grid min-w-0 flex-1 grid-cols-[0.75rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 gap-y-0.5 md:grid-cols-[0.75rem_minmax(0,1.5fr)_minmax(0,1.25fr)_minmax(0,1.2fr)_9rem]">
            <Shape mark={status.mark} className="mt-1 size-3 self-start" />
            <span className="min-w-0 break-words">
              <span className="font-medium">{name}</span> <Word status={status} />
            </span>
            <span className="col-start-2 text-muted-foreground md:col-start-auto">
              <SiteState site={site} />, on {server}
            </span>
            <span className="col-start-2 md:col-start-auto">
              {live ? (
                <span className={isOld ? 'text-muted-foreground' : ''}>
                  <Figure>{live.deployNumber}</Figure>
                  {live.since && (
                    <span className="text-muted-foreground">
                      {' '}
                      live for <Lasting since={live.since} />
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-muted-foreground">nothing yet</span>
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
            <Memory containers={containers} isOld={isOld} />
          </span>
        }
      >
        <div className="grid items-start gap-x-10 gap-y-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          {project.deploys ? (
            <Titled title={`Last deploys of ${name}`}>
              {isOpen && <Deploys name={project.deploys} now={now} />}
            </Titled>
          ) : (
            <p className="text-muted-foreground">Pulse has heard of no deploy.</p>
          )}
          <div className="flex min-w-0 flex-col gap-5">
            <Titled title={`Containers of ${name} on ${server}`}>
              <Containers containers={containers} isOld={isOld} />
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
            <p>
              {address && (
                <a
                  className="underline underline-offset-2 pointer-coarse:inline-block pointer-coarse:py-3"
                  href={`https://${address}`}
                >
                  Open {address}
                </a>
              )}
              {live && (
                <span className="text-muted-foreground">
                  {' '}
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
function Memory({ containers, isOld }: { containers: ContainerView[]; isOld: boolean }) {
  const numbers = containers.flatMap(({ memory }) => memory ?? []);
  const limits = containers.flatMap(({ limit }) => limit ?? []);
  const sum = (some: number[]) => some.reduce((all, one) => all + one, 0);
  const [used, unit] = bytes(sum(numbers));
  // Without a number or a limit of one of them, there is no whole to be a part of.
  const isWhole = [numbers, limits].every((some) => some.length === containers.length);
  const [most, unitOfMost] = bytes(sum(limits));
  return (
    <span className="col-start-3 row-start-1 flex flex-col gap-1 self-center text-right text-muted-foreground md:col-start-auto md:row-start-auto">
      {numbers.length === 0 ? (
        <span>no number</span>
      ) : (
        <>
          <span>
            <Figure className={isOld ? '' : 'text-foreground'}>{used}</Figure>
            <span className={isWhole && unit === unitOfMost ? 'md:hidden' : ''}> {unit}</span>
            {isWhole && (
              <span className="max-md:hidden">
                {' '}
                of <Figure>{most}</Figure> {unitOfMost}
              </span>
            )}
          </span>
          {isWhole && (
            <Bar
              value={sum(numbers)}
              max={sum(limits)}
              className={`max-md:hidden ${isOld ? 'opacity-50' : ''}`}
            />
          )}
        </>
      )}
    </span>
  );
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
