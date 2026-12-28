import { queryOptions, useQuery } from '@tanstack/react-query';
import { ask } from '@vyoh/server/page';
import { ModeSwitch } from '@vyoh/ui/mode-switch';
import { useEffect, useState } from 'react';
import { answerSchema } from '../contract/state.ts';
import { viewOf } from './model.ts';
import { Needs } from './needs.tsx';
import { Section } from './parts.tsx';
import { Project } from './projects.tsx';
import { Server } from './servers.tsx';

/** Pulse works it out as often. */
const EVERY_MS = 15_000;
/** Twice without an answer. After sleep a laptop has an old one, before it asks again. */
const LONGEST_WITHOUT_ANSWER = 45_000;

export const stateQuery = queryOptions({
  queryKey: ['state'],
  queryFn: ({ signal }) => ask('/api/state', answerSchema, { signal }),
  refetchInterval: EVERY_MS,
  // The title of the tab says what needs the owner, also behind another tab.
  refetchIntervalInBackground: true,
  // Without a network it would otherwise wait in silence, and the page would look fine.
  networkMode: 'always',
});

const TICK_MS = 5000;

/**
 * The time, so that every age on the page goes on between two answers. `backAt` is when
 * it last went on after standing still, as it does while a laptop sleeps.
 */
function useClock(): { time: number; backAt: number } {
  const [clock, setClock] = useState(() => ({ time: Date.now(), backAt: 0 }));
  useEffect(() => {
    const tick = () =>
      setClock(({ time, backAt }) => {
        const now = Date.now();
        return { time: now, backAt: now - time > 2 * TICK_MS ? now : backAt };
      });
    const timer = setInterval(tick, TICK_MS);
    // In a tab behind another the timer is slow.
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, []);
  return clock;
}

export function ConsolePage() {
  const { data, dataUpdatedAt, isError, isPending } = useQuery(stateQuery);
  const { time, backAt } = useClock();
  // An answer can be newer than the clock's last tick.
  const sinceAnswer = Math.max(0, time - dataUpdatedAt);
  // By the clock of the server, because that of a laptop can be wrong.
  const now = new Date(data ? Date.parse(data.now) + sinceAnswer : Date.now());
  const isOld = data !== undefined && sinceAnswer > LONGEST_WITHOUT_ANSWER;
  // Right after sleep the console had no time to answer yet.
  const isBack = isOld && time - backAt < 2 * TICK_MS;
  const own = isError ? 'no-console' : isBack ? 'asking' : isOld ? 'no-console' : null;
  const view = viewOf(data, own);
  const isLost = view.doubt !== null;
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-9 px-4 pt-3 pb-16 text-sm sm:px-8 sm:pt-5">
      <header className="flex items-center justify-between gap-4">
        <p className="font-medium">console</p>
        <ModeSwitch />
      </header>
      <main className="flex flex-col gap-9 sm:gap-10">
        {isPending ? (
          <h1 className="pt-3 text-2xl text-muted-foreground sm:pt-6">Asking pulse…</h1>
        ) : (
          <Needs view={view} now={now} />
        )}
        {view.servers.length > 0 && (
          <Section title="Servers">
            <div className="grid gap-3 md:grid-cols-2">
              {view.servers.map((server) => (
                <Server key={server.name} server={server} now={now} isLost={isLost} />
              ))}
            </div>
          </Section>
        )}
        {view.projects.length > 0 && (
          <Section title="Projects">
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {view.projects.map((project) => (
                <Project key={`${project.server}/${project.name}`} project={project} now={now} />
              ))}
            </ul>
          </Section>
        )}
      </main>
    </div>
  );
}
