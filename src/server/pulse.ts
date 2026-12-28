import type { Answer, State, Trouble } from '../contract/state.ts';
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

type Log = { warn: (details: object, message: string) => void; info: (message: string) => void };

/** Asks pulse, and remembers the last state that it gave. */
export function askPulse(
  { address, key, timeoutMs = 3000, reuseMs = 5000 }: PulseOptions,
  log: Log,
  closing: AbortSignal,
) {
  let last: { state: State; at: Date } | null = null;
  let trouble: Trouble | null = key === null ? 'no-key' : null;
  let askedAt = Number.NEGATIVE_INFINITY;
  let asking: Promise<void> | null = null;

  async function ask(): Promise<void> {
    const before = trouble;
    try {
      const response = await fetch(new URL('/api/state', address), {
        headers: { authorization: `Bearer ${key}` },
        signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), closing]),
        // The key is for this address only.
        redirect: 'error',
      });
      if (!response.ok) {
        await response.body?.cancel();
        trouble = response.status === 401 || response.status === 403 ? 'refused' : 'no-answer';
        if (trouble !== before) log.warn({ status: response.status }, 'pulse gives no state');
        return;
      }
      const answer = stateSchema.safeParse(await readJson(response));
      if (!answer.success) {
        trouble = 'unexpected';
        const where = answer.error.issues.slice(0, 5).map(({ path }) => path.join('.'));
        if (trouble !== before) log.warn({ where }, 'pulse breaks its contract');
        return;
      }
      last = { state: answer.data, at: new Date() };
      trouble = null;
      if (before !== null) log.info('pulse answers again');
    } catch (error) {
      if (closing.aborted) return;
      trouble = 'no-answer';
      if (trouble !== before) log.warn({ err: error }, 'pulse does not answer');
    } finally {
      askedAt = performance.now();
    }
  }

  return async (): Promise<Answer> => {
    if (key !== null && performance.now() - askedAt > reuseMs) {
      // Visitors at the same moment wait for the same answer.
      asking ??= ask().finally(() => {
        asking = null;
      });
      await asking;
    }
    return {
      now: new Date().toISOString(),
      trouble,
      answeredAt: last?.at.toISOString() ?? null,
      state: last?.state ?? null,
    };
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
