import { Refusal } from '@vyoh/server';
import type * as z from 'zod/mini';
import { type History, historySchema, type SignalName } from '../contract/history.ts';
import { sitesSchema } from '../contract/sites.ts';
import type { Answer, Trouble } from '../contract/state.ts';
import { stateSchema } from '../contract/state.ts';

export type PulseOptions = {
  /** Without a path. */
  address: string;
  /** Null when there is none, and then nothing is asked. */
  key: string | null;
  /** Pulse answers in milliseconds, so after this it does not. */
  timeoutMs?: number;
  /** For as long as this, the last answer is good enough for the next visitor too. */
  reuseMs?: number;
};

type Log = {
  warn: (details: object, message: string) => void;
  info: (details: object, message: string) => void;
};

/** Enough for ten deploys with what happened to their site in between, and for a week of nights. */
const MOST_FACTS = 60;

/** Asks pulse, and remembers the last state that it gave, and the last sites. */
export function askPulse(
  { address, key, timeoutMs = 3000, reuseMs = 5000 }: PulseOptions,
  log: Log,
  closing: AbortSignal,
) {
  let askedAt = Number.NEGATIVE_INFINITY;
  let asking: Promise<void> | null = null;

  const get = (path: string, patienceMs: number) =>
    fetch(new URL(path, address), {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.any([AbortSignal.timeout(patienceMs), closing]),
      // The key is for this address only.
      redirect: 'error',
    });

  function source<Schema extends z.ZodMiniType>(path: string, schema: Schema, patienceMs: number) {
    const known: {
      last: { answer: z.output<Schema>; at: Date } | null;
      trouble: Trouble | null;
    } = { last: null, trouble: key === null ? 'no-key' : null };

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

  const state = source('/api/state', stateSchema, timeoutMs);
  // Pulse has these ready in its memory. Without them the state still counts, so it does
  // not wait long for them.
  const sites = source('/api/sites', sitesSchema, timeoutMs / 3);
  async function ask(): Promise<void> {
    await Promise.all([state.ask(), sites.ask()]);
    askedAt = performance.now();
  }

  async function lookAtState(): Promise<Answer> {
    if (key !== null && performance.now() - askedAt > reuseMs) {
      // Visitors at the same moment wait for the same answer.
      asking ??= ask().finally(() => {
        asking = null;
      });
      await asking;
    }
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

  return { state: lookAtState, history: lookAtHistory };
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
