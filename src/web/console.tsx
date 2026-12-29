import { queryOptions, useQuery } from '@tanstack/react-query';
import { ask } from '@vyoh/server/page';
import { ModeSwitch } from '@vyoh/ui/mode-switch';
import { useEffect, useMemo, useState } from 'react';
import { answerSchema } from '../contract/state.ts';
import { Job } from './jobs.tsx';
import { viewOf } from './model.ts';
import { Needs } from './needs.tsx';
import { Section } from './parts.tsx';
import { Project } from './projects.tsx';
import { Server } from './servers.tsx';
import { Sites } from './sites.tsx';
import { setClockOfServer } from './times.tsx';

/** Pulse works it out as often. */
const EVERY_MS = 15_000;
/** Twice without an answer. After sleep a laptop has an old one, before it asks again. */
const LONGEST_WITHOUT_ANSWER = 45_000;

export const stateQuery = queryOptions({
  queryKey: ['state'],
  queryFn: async ({ signal }) => {
    const answer = await ask('/api/state', answerSchema, { signal });
    setClockOfServer(answer.now);
    return answer;
  },
  refetchInterval: EVERY_MS,
  // The title of the tab says what needs the owner, also behind another tab.
  refetchIntervalInBackground: true,
  // Without a network it would otherwise wait in silence, and the page would look fine.
  networkMode: 'always',
});

const TICK_MS = 5000;

/**
 * Says that an answer is too old to count, and draws the page again only when that changes.
 * "asking" is for right after sleep, when the console had no time to answer yet.
 */
function useSilence(answeredAt: number): 'asking' | 'no-console' | null {
  const [silence, setSilence] = useState<{ after: number; is: 'asking' | 'no-console' }>();
  useEffect(() => {
    let last = Date.now();
    // When the clock last went on after standing still, as it does while a laptop sleeps,
    // and when that began.
    let backAt = 0;
    let stoodAt = 0;
    const tick = () => {
      const now = Date.now();
      if (now - last > 2 * TICK_MS) {
        backAt = now;
        stoodAt = last;
      }
      last = now;
      if (answeredAt === 0 || now - answeredAt <= LONGEST_WITHOUT_ANSWER) return;
      // In a hidden tab every tick comes late, so an answer that was old before that is no
      // reason to wait again.
      const wasOld = stoodAt - answeredAt > LONGEST_WITHOUT_ANSWER;
      const is = !wasOld && now - backAt < 2 * TICK_MS ? 'asking' : 'no-console';
      setSilence((before) =>
        before?.after === answeredAt && before.is === is ? before : { after: answeredAt, is },
      );
    };
    const timer = setInterval(tick, TICK_MS);
    // In a tab behind another the timer is slow.
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [answeredAt]);
  return silence?.after === answeredAt ? silence.is : null;
}

export function ConsolePage() {
  const { data, dataUpdatedAt, isError, isPending } = useQuery(stateQuery);
  const silence = useSilence(dataUpdatedAt);
  const own = isError ? 'no-console' : silence;
  const view = useMemo(() => viewOf(data, own), [data, own]);
  // By the clock of the server, because that of a laptop can be wrong. The ages on the page
  // go on by themselves.
  const now = useMemo(() => new Date(data?.now ?? Date.now()), [data]);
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
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {view.projects.map((project) => (
                <Project
                  key={`${project.server}/${project.name}`}
                  project={project}
                  gaps={view.gaps}
                  now={now}
                />
              ))}
            </ul>
          </Section>
        )}
        {data?.state && <Sites groups={view.groups} now={now} />}
        {view.jobs.length > 0 && (
          <Section title="Jobs">
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {view.jobs.map((job) => (
                <Job key={job.key} job={job} gaps={view.gaps} now={now} />
              ))}
            </ul>
          </Section>
        )}
      </main>
    </div>
  );
}
