import { Refusal } from '@vyoh/server';
import type * as z from 'zod/mini';
import { type History, historySchema, type SignalName } from '../contract/history.ts';
import {
  answerTimesSchema,
  containerSchema,
  latestSchema,
  type NowAnswer,
  type Numbers,
  type Period,
  projectsSchema,
  type RunsAnswer,
  runsSchema,
  serversSchema,
} from '../contract/numbers.ts';
import { sitesSchema } from '../contract/sites.ts';
import type { Answer, Trouble } from '../contract/state.ts';
import { stateSchema } from '../contract/state.ts';
import { moveTo, newestOf } from './steps.ts';

export type PulseOptions = {
  /** Without a path. */
  address: string;
  /** Null when there is none, and then nothing is asked. */
  key: string | null;
  /** Pulse answers in milliseconds, so after this it does not. */
  timeoutMs?: number;
  /** For numbers over time it asks its store, which can take longer. */
  numbersTimeoutMs?: number;
  /** For as long as this, the last answer is good enough for the next visitor too. */
  reuseMs?: number;
};

type Log = {
  warn: (details: object, message: string) => void;
  info: (details: object, message: string) => void;
};

/** Enough for ten deploys with what happened to their site in between, and for a week of nights. */
const MOST_FACTS = 60;
const CONTAINER = 'gg.vyoh.container';

type Kept<What> = { answer: What; at: Date };
type Known<What> = { last: Kept<What> | null; trouble: Trouble | null };

/** Asks pulse, and remembers the last state that it gave, and the last sites. */
export function askPulse(
  { address, key, timeoutMs = 3000, numbersTimeoutMs = 10_000, reuseMs = 5000 }: PulseOptions,
  log: Log,
  closing: AbortSignal,
) {
  const get = (path: string, patienceMs: number) =>
    fetch(new URL(path, address), {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.any([AbortSignal.timeout(patienceMs), closing]),
      // The key is for this address only.
      redirect: 'error',
    });

  function source<Schema extends z.ZodMiniType>(path: string, schema: Schema, patienceMs: number) {
    const known: Known<z.output<Schema>> = {
      last: null,
      trouble: key === null ? 'no-key' : null,
    };

    async function ask(): Promise<void> {
      const before = known.trouble;
      try {
        const response = await get(path, patienceMs);
        const { ok, status } = response;
        if (!ok) {
          await response.body?.cancel();
          known.trouble = status === 401 || status === 403 ? 'refused' : 'no-answer';
          if (known.trouble !== before) log.warn({ path, status }, 'pulse gives no answer');
          return;
        }
        const answer = schema.safeParse(await readJson(response));
        if (!answer.success) {
          known.trouble = 'unexpected';
          const where = answer.error.issues.slice(0, 5).map((issue) => issue.path.join('.'));
          if (known.trouble !== before) log.warn({ path, where }, 'pulse breaks its contract');
          return;
        }
        known.last = { answer: answer.data, at: new Date() };
        known.trouble = null;
        if (before !== null) log.info({ path }, 'pulse answers again');
      } catch (error) {
        if (closing.aborted) return;
        known.trouble = 'no-answer';
        if (known.trouble !== before) log.warn({ path, err: error }, 'pulse does not answer');
      }
    }
    return { known, ask };
  }

  /** Asks again only when the last time was too long ago. */
  function unlessJustAsked(ask: () => Promise<unknown>) {
    let askedAt = Number.NEGATIVE_INFINITY;
    let asking: Promise<void> | null = null;
    return async (): Promise<void> => {
      if (key === null || performance.now() - askedAt <= reuseMs) return;
      // Visitors at the same moment wait for the same answer.
      asking ??= ask()
        .then(() => {
          askedAt = performance.now();
        })
        .finally(() => {
          asking = null;
        });
      await asking;
    };
  }

  const state = source('/api/state', stateSchema, timeoutMs);
  // Pulse has these ready in its memory. Without them the state still counts, so it does
  // not wait long for them.
  const sites = source('/api/sites', sitesSchema, timeoutMs / 3);
  const refresh = unlessJustAsked(() => Promise.all([state.ask(), sites.ask()]));

  async function lookAtState(): Promise<Answer> {
    await refresh();
    return {
      now: new Date().toISOString(),
      trouble: state.known.trouble,
      answeredAt: state.known.last?.at.toISOString() ?? null,
      state: state.known.last?.answer ?? null,
      sites: sites.known.last?.answer ?? null,
    };
  }

  /** Not kept: it is asked when someone opens a row. Throws when it does not come. */
  async function lookAtHistory({ source, type, subject }: SignalName): Promise<History> {
    // Only what is on the page, so nobody can use the key to look around.
    const isShown = state.known.last?.answer.signals.some(
      (one) => one.source === source && one.type === type && one.subject === subject,
    );
    if (!isShown) throw new Refusal(404, 'There is no history of this one.');
    const query = new URLSearchParams({ source, type, subject, most: `${MOST_FACTS}` });
    const response = await get(`/api/facts?${query}`, timeoutMs);
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`pulse answers ${response.status} to the history of ${type}`);
    }
    return historySchema.parse(await readJson(response));
  }

  const numbers = <Schema extends z.ZodMiniType>(path: string, schema: Schema) => {
    const { known, ask } = source(`/api/numbers/${path}`, schema, numbersTimeoutMs);
    return { known, refresh: unlessJustAsked(ask) };
  };
  const of = (period: Period) => ({
    servers: numbers(`servers?period=${period}`, serversSchema),
    projects: numbers(`projects?period=${period}`, projectsSchema),
    sites: numbers(`sites?period=${period}`, answerTimesSchema),
  });
  const periods = { day: of('day'), week: of('week'), month: of('month') };
  const latest = numbers('now', latestSchema);
  const runs = source('/api/runs', runsSchema, timeoutMs);
  const refreshRuns = unlessJustAsked(runs.ask);

  async function lookAtNumbers(period: Period): Promise<Numbers> {
    const { servers, projects, sites } = periods[period];
    const month = periods.month.servers;
    const all = [...new Set([servers, projects, sites, month])];
    await Promise.all(all.map((one) => one.refresh()));
    const ofServers = servers.known.last?.answer;
    const ofProjects = projects.known.last?.answer;
    const ofSites = sites.known.last?.answer;
    const parts = [ofServers, ofProjects, ofSites].flatMap((one) => one ?? []);
    const [first] = parts;
    const from = newestOf(parts);
    return {
      // The disks have days of their own, and say for themselves how far they go.
      ...howKept([servers.known, projects.known, sites.known]),
      period,
      graphs:
        first && from
          ? {
              from,
              stepSeconds: first.stepSeconds,
              servers: ofServers ? moveTo(ofServers.servers, ofServers, from) : [],
              projects: ofProjects ? moveTo(ofProjects.projects, ofProjects, from) : [],
              sites: ofSites ? moveTo(ofSites.sites, ofSites, from) : [],
            }
          : null,
      disks: month.known.last?.answer ?? null,
    };
  }

  async function lookAtNow(): Promise<NowAnswer> {
    await latest.refresh();
    return { ...howKept([latest.known]), latest: latest.known.last?.answer ?? null };
  }

  async function lookAtRuns(): Promise<RunsAnswer> {
    await refreshRuns();
    return { ...howKept([runs.known]), runs: runs.known.last?.answer.runs ?? null };
  }

  /** Not kept, and only of a container with a problem. Throws when it does not come. */
  async function lookAtContainer(server: string, name: string) {
    const isOpen = state.known.last?.answer.problems.some(
      (one) =>
        one.server === server &&
        one.parts.some(({ type, subject }) => type === CONTAINER && subject === name),
    );
    if (!isOpen) throw new Refusal(404, 'There is no problem with this container.');
    const query = new URLSearchParams({ server, name });
    const response = await get(`/api/numbers/container?${query}`, numbersTimeoutMs);
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`pulse answers ${response.status} to the memory of ${name}`);
    }
    return containerSchema.parse(await readJson(response));
  }

  return {
    state: lookAtState,
    history: lookAtHistory,
    numbers: lookAtNumbers,
    now: lookAtNow,
    runs: lookAtRuns,
    container: lookAtContainer,
  };
}

/** Text that is no JSON breaks the contract too. An answer that stops halfway is no answer. */
async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Of answers that count together: the trouble of any, and the age of the oldest. */
function howKept(all: Known<unknown>[]) {
  const times = all.map(({ last }) => last?.at.getTime() ?? null);
  const oldest = times.includes(null) ? null : Math.min(...times.map(Number));
  return {
    trouble: all.find(({ trouble }) => trouble !== null)?.trouble ?? null,
    answeredAt: oldest === null ? null : new Date(oldest).toISOString(),
  };
}
