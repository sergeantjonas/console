import { Bar } from '@vyoh/ui/bars';
import { Icon } from '@vyoh/ui/icon';
import { arrowUpRightIcon, boxIcon, databaseIcon } from '@vyoh/ui/icons';
import type { ReactNode } from 'react';
import { bytes } from './format.ts';
import type { ContainerView, Mark } from './model.ts';

const COLOUR: Record<Mark, string> = {
  fine: 'text-success',
  late: 'text-warning',
  broken: 'text-destructive',
  unknown: 'text-muted-foreground',
};

export function Shape({ mark, className = 'size-3' }: { mark: Mark; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={`shrink-0 ${COLOUR[mark]} ${className}`}>
      {mark === 'fine' && <circle cx="6" cy="6" r="4.25" fill="currentColor" />}
      {mark === 'late' && <path d="M6 1 11.4 10.6H.6Z" fill="currentColor" />}
      {mark === 'broken' && (
        <path d="m2 2 8 8m0-8-8 8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      )}
      {mark === 'unknown' && (
        <circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      )}
    </svg>
  );
}

/** A word that stands for a state is coloured only when it needs the owner. */
export const Word = ({
  status: { mark, word },
}: {
  status: { mark: Mark | null; word: string };
}) => (
  <span
    className={
      mark === 'late' || mark === 'broken' ? `font-medium ${COLOUR[mark]}` : 'text-muted-foreground'
    }
  >
    {word}
  </span>
);

export const Figure = ({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={`font-figures text-[0.8125rem] tabular-nums [word-spacing:-0.25em] ${className}`}
  >
    {children}
  </span>
);

/** To another site. `more` is only for a screen reader. */
export const OutLink = ({
  href,
  children,
  more,
}: {
  href: string;
  children: string;
  more?: string;
}) => (
  <a
    className="wrap-anywhere underline underline-offset-2 pointer-coarse:inline-block pointer-coarse:py-3"
    href={href}
  >
    {children.slice(0, -2)}
    {/* The arrow never stands alone on a line. Only two letters hold it, so a long address can break. */}
    <span className="whitespace-nowrap">
      {children.slice(-2)}
      <Icon of={arrowUpRightIcon} className="-mr-[0.15em]" />
    </span>
    {more && <span className="sr-only"> {more}</span>}
  </a>
);

export const Section = ({
  title,
  side,
  children,
}: {
  title: string;
  side?: ReactNode;
  children: ReactNode;
}) => (
  <section aria-label={title} className="flex flex-col gap-3">
    <div className="flex items-center justify-between gap-4">
      <h2 className="font-medium text-muted-foreground">{title}</h2>
      {side}
    </div>
    {children}
  </section>
);

export function Containers({
  containers,
  isOld,
  hasKinds = false,
}: {
  containers: ContainerView[];
  isOld: boolean;
  /** Tells the database of a project from the rest of it. */
  hasKinds?: boolean;
}) {
  return (
    <ul className="grid grid-cols-[minmax(3.75rem,auto)_minmax(2rem,1fr)_auto] gap-x-3 gap-y-1">
      {containers.map(({ name, status, memory, limit }) => (
        <li key={name} className="col-span-3 grid grid-cols-subgrid items-center">
          <span className="flex min-w-0 items-center gap-1.5">
            {status?.mark && <Shape mark={status.mark} className="size-2.5" />}
            {hasKinds && (
              <Icon
                of={name === 'database' ? databaseIcon : boxIcon}
                className="text-muted-foreground"
              />
            )}
            <span className="truncate text-muted-foreground">{name}</span>
          </span>
          {status ? (
            <span className="col-span-2">
              <Word status={status} />
            </span>
          ) : (
            <>
              {memory !== null && limit ? (
                <Bar value={memory} max={limit} className={isOld ? 'opacity-50' : ''} />
              ) : (
                <span />
              )}
              <span className="text-right text-muted-foreground">
                {memory === null ? (
                  'no number'
                ) : (
                  <>
                    <Figure className={isOld ? '' : 'text-foreground'}>{bytes(memory)[0]}</Figure>
                    {limit && bytes(limit)[1] !== bytes(memory)[1] && ` ${bytes(memory)[1]}`}
                    {limit && (
                      <>
                        {' '}
                        of <Figure>{bytes(limit)[0]}</Figure>
                      </>
                    )}{' '}
                    {bytes(limit ?? memory)[1]}
                  </>
                )}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export const DeployKey = () => (
  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <i
      aria-hidden="true"
      className="border-4 border-b-0 border-transparent border-t-[6px] border-t-foreground"
    />
    a deploy
  </span>
);
export const OutageKey = () => (
  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <i aria-hidden="true" className="h-3 w-[3px] bg-destructive" />
    down
  </span>
);
