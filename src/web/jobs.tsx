import { Disclosure } from '@vyoh/ui/disclosure';
import { useState } from 'react';
import type { Sites } from '../contract/sites.ts';
import { moment } from './format.ts';
import { JobHistory } from './history.tsx';
import type { JobView } from './model.ts';
import { Figure, Shape, Word } from './parts.tsx';

export function Job({ job, gaps, now }: { job: JobView; gaps: Sites['gaps']; now: Date }) {
  const { title, status, result, at, name } = job;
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
        {isOpen &&
          (name ? (
            <JobHistory job={job} name={name} gaps={gaps} now={now} />
          ) : (
            <p className="text-muted-foreground">Pulse has not heard it yet.</p>
          ))}
      </Disclosure>
    </li>
  );
}
