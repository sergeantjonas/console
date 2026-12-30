import { Disclosure } from '@vyoh/ui/disclosure';
import { type ReactNode, useEffect } from 'react';
import type { Disks } from '../contract/numbers.ts';
import { duration, moment } from './format.ts';
import { ContainerGraph, DiskGraph } from './graphs.tsx';
import type { Doubt, Mark, ProblemView, Status, View } from './model.ts';
import { Figure, Shape, Word } from './parts.tsx';
import { Lasting } from './times.tsx';

const DOUBTS: Record<Doubt, { title: string; text?: string }> = {
  asking: { title: 'Asking again…' },
  'no-console': { title: 'The console does not answer' },
  'no-key': { title: 'The console has no key for pulse' },
  'no-answer': { title: 'Pulse does not answer' },
  refused: { title: 'Pulse refuses the console', text: 'It does not know the key.' },
  unexpected: { title: 'Pulse answers something else', text: 'It breaks its contract.' },
  stopped: { title: 'Pulse stopped looking', text: 'It answers, but works nothing out.' },
};

type Headline = { mark: Mark; title: string; text: ReactNode };

function headline({ doubt, problems, unsettled, unknown, asOf }: View, now: Date): Headline {
  const age = asOf && <Lasting since={asOf} />;
  if (doubt) {
    const { title, text = '' } = DOUBTS[doubt];
    const rest = asOf ? (
      <>
        Everything below is unknown. It is how things were {age} ago, at {moment(asOf, now)}.
      </>
    ) : (
      'Nothing is known.'
    );
    const all = (
      <>
        {text} {rest}
      </>
    );
    return { mark: 'unknown', title, text: all };
  }
  const looked = <>Pulse looked {age} ago.</>;
  const count = problems.length;
  if (count > 0) {
    const mark = problems.some(({ status }) => status.mark === 'broken') ? 'broken' : 'late';
    return {
      mark,
      title: count === 1 ? '1 thing needs you' : `${count} things need you`,
      text: looked,
    };
  }
  if (unsettled.length > 0) {
    const names = unsettled.slice(0, 3).join(', ');
    const more = unsettled.length > 3 ? ` and ${unsettled.length - 3} more` : '';
    const text = (
      <>
        Late or failed: {names}
        {more}. Pulse waits before it calls that a problem. {looked}
      </>
    );
    return { mark: 'late', title: 'Something may need you soon', text };
  }
  if (unknown > 0) {
    const title = 'Nothing needs you, as far as pulse knows';
    return {
      mark: 'unknown',
      title,
      text: (
        <>
          {unknown} unknown. {looked}
        </>
      ),
    };
  }
  return {
    mark: 'fine',
    title: 'Nothing needs you',
    text: <>Everything that reports is fine. {looked}</>,
  };
}

export function Needs({ view, disks, now }: { view: View; disks: Disks | null; now: Date }) {
  const { mark, title, text } = headline(view, now);
  // What was open in an old answer is not what needs the owner now.
  const isLost = view.doubt !== null;
  // It says nothing new, and lasts a moment.
  const isAsking = view.doubt === 'asking';
  useEffect(() => {
    if (!isAsking) document.title = `${title} · console`;
  }, [title, isAsking]);
  return (
    <section aria-labelledby="needs" className="flex flex-col gap-5">
      <div className="flex items-start gap-3.5 pt-3 sm:gap-4 sm:pt-6">
        <Shape mark={mark} className="mt-[0.4rem] size-5 sm:mt-2 sm:size-6" />
        <div className="flex flex-col gap-1">
          <h1
            id="needs"
            className="text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-[2rem]"
          >
            {title}
          </h1>
          <p className="text-muted-foreground">{text}</p>
          {/* Only the title: the rest changes every few seconds. */}
          <p role="status" className="sr-only">
            {isAsking ? '' : title}
          </p>
        </div>
      </div>
      {view.problems.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {view.problems.map((problem) => (
            <ProblemRow key={problem.id} problem={problem} now={now} isLost={isLost}>
              <GraphOf graph={problem.graph} view={view} disks={disks} now={now} />
            </ProblemRow>
          ))}
        </ul>
      )}
      {view.missed.length > 0 && (
        <Disclosure
          className="overflow-hidden rounded-lg border border-border [&>summary]:px-3.5 sm:[&>summary]:px-4 [&>div]:px-3.5 sm:[&>div]:px-4"
          summary={
            <span>{view.missed.length} in the last 7 days were over before you were told</span>
          }
        >
          <ul className="flex flex-col gap-2">
            {view.missed.map(({ id, title, status, where, since, until }) => (
              <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>
                  {title}{' '}
                  <span className="text-muted-foreground">
                    {status.word}
                    {where && <> {where}</>}
                  </span>
                </span>
                <span className="text-muted-foreground">
                  <Figure>{moment(since, now)}</Figure>, for{' '}
                  <Figure>{until && duration(Date.parse(until) - Date.parse(since))}</Figure>
                </span>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </section>
  );
}

function ProblemRow({
  problem,
  now,
  isLost,
  children,
}: {
  problem: ProblemView;
  now: Date;
  isLost: boolean;
  children: ReactNode;
}) {
  const { title, text, where, also, since, told } = problem;
  const status: Status = isLost ? { mark: 'unknown', word: problem.status.word } : problem.status;
  return (
    <li className="grid grid-cols-[0.75rem_minmax(0,1fr)] gap-x-3 gap-y-1 px-3.5 py-3 sm:grid-cols-[0.75rem_minmax(0,1fr)_auto] sm:px-4">
      <Shape mark={status.mark} className="mt-1 size-3" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p>
          <span className="font-medium">{title}</span> <Word status={status} />
          {where && <span className="text-muted-foreground"> {where}</span>}
        </p>
        {text && (
          <p className="break-words text-pretty text-muted-foreground first-letter:uppercase">
            {text}
          </p>
        )}
        {also.map((line) => (
          <p key={line} className="break-words text-pretty">
            {line}
          </p>
        ))}
      </div>
      <div className="col-start-2 flex flex-wrap gap-x-3 text-muted-foreground sm:col-start-3 sm:flex-col sm:items-end sm:gap-0.5">
        <span>
          {!isLost && (
            <>
              <Lasting since={since} className="text-foreground" />,{' '}
            </>
          )}
          since <Figure>{moment(since, now)}</Figure>
        </span>
        <span className="text-[0.8125rem]">{told}</span>
      </div>
      <div className="col-start-2 mt-1 max-w-2xl empty:hidden">{children}</div>
    </li>
  );
}

/** Its memory says whether a container ran into its limit, and the disk how fast it fills up. */
function GraphOf({
  graph,
  view,
  disks,
  now,
}: {
  graph: ProblemView['graph'];
  view: View;
  disks: Disks | null;
  now: Date;
}) {
  if (!graph) return null;
  const isOld = view.doubt !== null;
  if (graph.of === 'container') {
    return <ContainerGraph server={graph.server} name={graph.name} isOld={isOld} />;
  }
  const server = view.servers.find(({ name }) => name === graph.server);
  return server ? <DiskGraph server={server} disks={disks} now={now} isOld={isOld} /> : null;
}
