import { queryOptions, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ask } from '@vyoh/server/page';
import { ModeSwitch } from '@vyoh/ui/mode-switch';
import { Moments } from '@vyoh/ui/moment';
import { useEffect, useMemo, useState } from 'react';
import { answerSchema } from '../contract/state.ts';
import { Backups } from './backups.tsx';
import { Clock } from './clock.tsx';
import { moment } from './format.ts';
import { Job } from './jobs.tsx';
import { viewOf } from './model.ts';
import { Needs } from './needs.tsx';
import { nowQuery, numbersQuery, runsQuery, timelineOf } from './numbers.ts';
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

const page = getRouteApi('/');

export function ConsolePage() {
  const { data, dataUpdatedAt, isError, isPending } = useQuery(stateQuery);
  const { period = 'day' } = page.useSearch();
  const navigate = page.useNavigate();
  const numbers = useQuery(numbersQuery(period));
  const latestAnswer = useQuery(nowQuery);
  const runsAnswer = useQuery(runsQuery);
  const runs = runsAnswer.data?.runs ?? null;
  const areRunsAway = runsAnswer.isError || Boolean(runsAnswer.data?.trouble);
  const silence = useSilence(dataUpdatedAt);
  const own = isError ? 'no-console' : silence;
  const view = useMemo(() => viewOf(data, own), [data, own]);
  // By the clock of the server, because that of a laptop can be wrong. The ages on the page
  // go on by themselves.
  const now = useMemo(() => new Date(data?.now ?? Date.now()), [data]);
  const isLost = view.doubt !== null;

  const graphs = numbers.data?.graphs ?? null;
  const disks = numbers.data?.disks ?? null;
  const isAway = numbers.isError || Boolean(numbers.data?.trouble);
  // The numbers of now are of now, or of when everything else on the page was true.
  const isNowAway = latestAnswer.isError || Boolean(latestAnswer.data?.trouble);
  const latest = isNowAway && !isLost ? null : (latestAnswer.data?.latest ?? null);
  // What is drawn can still be the period before.
  const shown = graphs ? (numbers.data?.period ?? period) : period;
  const { from, step, count } = timelineOf(shown, graphs, now);
  const time = useMemo(() => ({ period: shown, from, step, count }), [shown, from, step, count]);
  const sinces = (graphs?.servers ?? []).flatMap(({ since }) => since ?? []).toSorted();
  const jobs = [view.jobs.slice(0, Math.ceil(view.jobs.length / 2))];
  if (view.jobs.length > 1) jobs.push(view.jobs.slice(Math.ceil(view.jobs.length / 2)));
  return (
    <div className="mx-auto flex max-w-[92rem] flex-col gap-6 px-4 pt-3 pb-16 text-sm sm:px-8 sm:pt-5">
      <header className="flex items-center justify-between gap-4">
        <p className="font-medium">console</p>
        <ModeSwitch />
      </header>
      <main>
        <Moments count={count} after={1} start={from / step} className="flex flex-col gap-7">
          {isPending ? (
            <h1 className="pt-3 text-2xl text-muted-foreground sm:pt-6">Asking pulse…</h1>
          ) : (
            <Needs view={view} disks={disks} now={now} />
          )}
          {data?.state && (
            <Clock
              time={time}
              period={period}
              onPeriod={(chosen) =>
                navigate({
                  search: chosen === 'day' ? {} : { period: chosen },
                  replace: true,
                  resetScroll: false,
                })
              }
              isEmpty={!graphs}
              note={noteOf({
                isAway: isAway && !isLost,
                answeredAt: graphs && (numbers.data?.answeredAt ?? null),
                hasGraphs: graphs !== null,
                hasDisks: disks !== null || isLost,
                since: sinces[0] && Date.parse(sinces[0]) > from ? sinces[0] : null,
                now,
              })}
            />
          )}
          {view.servers.length > 0 && (
            <Section title="Servers">
              <div className="grid gap-3 md:grid-cols-2">
                {view.servers.map((server) => (
                  <Server
                    key={server.name}
                    server={server}
                    numbers={graphs?.servers.find(({ name }) => name === server.name)}
                    latest={latest?.servers.find(({ name }) => name === server.name)}
                    disks={disks}
                    time={time}
                    now={now}
                    isLost={isLost}
                  />
                ))}
              </div>
            </Section>
          )}
          {view.projects.length > 0 && (
            <Section title="Projects, their memory" side={<DeployKey />}>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                {view.projects.map((project) => {
                  const isIt = (one: { name: string; server: string }) =>
                    one.name === project.name && one.server === project.server;
                  return (
                    <Project
                      key={`${project.server}/${project.name}`}
                      project={project}
                      numbers={graphs?.projects.find(isIt)}
                      latest={latest?.projects.find(isIt)}
                      runs={runs}
                      areRunsAway={areRunsAway}
                      time={time}
                      gaps={view.gaps}
                      now={now}
                    />
                  );
                })}
              </ul>
            </Section>
          )}
          {data?.state && (
            <Section title="Sites and backups" side={<OutageKey />}>
              <Sites
                groups={view.groups}
                graphs={graphs}
                latest={latest}
                time={time}
                now={now}
                backups={
                  <Backups
                    jobs={view.jobs}
                    runs={runs}
                    answeredAt={runsAnswer.data?.answeredAt ?? null}
                    isAway={areRunsAway}
                    gaps={view.gaps}
                    now={now}
                  />
                }
              />
            </Section>
          )}
          {view.jobs.length > 0 && (
            <Section title="Jobs">
              <div className="grid items-start gap-3 min-[60rem]:grid-cols-2">
                {jobs.map((some) => (
                  <ul
                    key={some[0]?.key}
                    className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
                  >
                    {some.map((job) => (
                      <Job key={job.key} job={job} gaps={view.gaps} now={now} />
                    ))}
                  </ul>
                ))}
              </div>
            </Section>
          )}
        </Moments>
      </main>
    </div>
  );
}

/** What the graphs cannot say themselves, once for all of them. */
function noteOf({
  isAway,
  answeredAt,
  hasGraphs,
  hasDisks,
  since,
  now,
}: {
  isAway: boolean;
  answeredAt: string | null;
  hasGraphs: boolean;
  hasDisks: boolean;
  since: string | null;
  now: Date;
}): string | null {
  if (isAway && !hasGraphs) {
    return 'The numbers over time do not answer just now. Memory and disk are those of now.';
  }
  if (isAway) {
    const age = answeredAt
      ? `The graphs are of ${moment(answeredAt, now)}.`
      : 'Some graphs are empty.';
    return `The numbers over time do not answer just now. ${age}`;
  }
  if (hasGraphs && !hasDisks) return 'The disks of the last 30 days do not answer just now.';
  return since && `Measured since ${moment(since, now)}.`;
}

const DeployKey = () => (
  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <i
      aria-hidden="true"
      className="border-4 border-b-0 border-transparent border-t-[6px] border-t-foreground"
    />
    a deploy
  </span>
);
const OutageKey = () => (
  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <i aria-hidden="true" className="h-3 w-[3px] bg-destructive" />
    down
  </span>
);
