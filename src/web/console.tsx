import { queryOptions, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { ask } from '@vyoh/server/page';
import { Choice } from '@vyoh/ui/choice';
import { ModeSwitch } from '@vyoh/ui/mode-switch';
import { Moments } from '@vyoh/ui/moment';
import { useEffect, useMemo, useState } from 'react';
import { answerSchema } from '../contract/state.ts';
import { Clock } from './clock.tsx';
import { moment } from './format.ts';
import { viewOf } from './model.ts';
import { Needs } from './needs.tsx';
import { nowQuery, numbersQuery, runsQuery, timelineOf } from './numbers.ts';
import { type OfView, Overview } from './overview.tsx';
import { Timeline } from './timeline.tsx';
import { setClockOfServer } from './times.tsx';
import { VIEWS } from './view.ts';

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
  const search = page.useSearch();
  const { view: viewName = 'overview', period = 'day' } = search;
  const isTimeline = viewName === 'timeline';
  const navigate = page.useNavigate();
  const numbers = useQuery(numbersQuery(period));
  const latestAnswer = useQuery(nowQuery);
  const runsAnswer = useQuery(runsQuery);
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
  const clock = (
    <Clock
      time={time}
      period={period}
      onPeriod={(chosen) =>
        navigate({
          // A day is what the address leaves out.
          search: { ...search, period: chosen === 'day' ? undefined : chosen },
          replace: true,
          resetScroll: false,
        })
      }
      hasLanes={isTimeline}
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
  );
  const parts: OfView = {
    clock,
    view,
    graphs,
    latest,
    disks,
    time,
    now,
    isLost,
    runs: runsAnswer.data?.runs ?? null,
    runsAt: runsAnswer.data?.answeredAt ?? null,
    areRunsAway,
  };
  return (
    <div className="mx-auto flex max-w-[92rem] flex-col gap-6 px-4 pt-3 pb-16 text-sm sm:px-8 sm:pt-5">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <p className="font-medium">console</p>
        <Choice
          label="View"
          options={VIEWS}
          value={viewName}
          onChange={(chosen) =>
            navigate({
              search: { ...search, view: chosen },
              replace: true,
              resetScroll: false,
            })
          }
          className="max-sm:order-last max-sm:w-full max-sm:[&_label]:flex-1 max-sm:[&_label]:justify-center max-sm:[&_label]:text-center"
        />
        <ModeSwitch className="ml-auto" />
      </header>
      <main>
        <Moments count={count} after={1} start={from / step} className="flex flex-col gap-7">
          {isPending ? (
            <h1 className="pt-3 text-2xl text-muted-foreground sm:pt-6">Asking pulse…</h1>
          ) : (
            <Needs view={view} disks={disks} now={now} />
          )}
          {data?.state && (isTimeline ? <Timeline {...parts} /> : <Overview {...parts} />)}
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
