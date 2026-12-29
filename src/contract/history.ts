// zod/mini, for the same reason as in state.ts.
import * as z from 'zod/mini';
import type { Pulse } from './others/pulse.ts';

const moment = () => z.iso.datetime();

/** Which signal, as the state names it. */
export const signalSchema = z.object({
  source: z.string(),
  type: z.string(),
  subject: z.string(),
});
export type SignalName = z.infer<typeof signalSchema>;

/** The last facts of one signal, the newest first. */
export const historySchema = z.object({
  facts: z.array(
    z.object({
      id: z.string(),
      time: moment(),
      outcome: z.enum(['ok', 'failed', 'skipped']),
      text: z.nullable(z.string()),
      data: z.record(z.string(), z.unknown()),
    }),
  ),
});
type Fits<Given extends Read, Read> = Given;
/** Does not compile when pulse's contract no longer gives what the console reads. */
export type HistoryGivenByPulse = Fits<Pulse['GET /api/facts'][200], z.input<typeof historySchema>>;

export type History = z.infer<typeof historySchema>;
export type Fact = History['facts'][number];
