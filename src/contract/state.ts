// zod/mini and not zod: the page checks answers against this file too, and
// the full library adds 15 kB to its script after compression.
import * as z from 'zod/mini';
import type { Pulse } from './others/pulse.ts';
import { sitesSchema } from './sites.ts';

const moment = () => z.iso.datetime();

const problem = {
  id: z.string(),
  kind: z.string(),
  subject: z.nullable(z.string()),
  server: z.nullable(z.string()),
  since: moment(),
  parts: z.array(
    z.object({ source: z.string(), type: z.string(), subject: z.nullable(z.string()) }),
  ),
};

/**
 * What the console reads in an answer of pulse. The types of pulse's contract check
 * nothing while the console runs, and this does.
 */
export const stateSchema = z.object({
  lastRoundAt: z.nullable(moment()),
  problems: z.array(z.object({ ...problem, message: z.string() })),
  missed: z.array(z.object({ ...problem, closedAt: moment() })),
  signals: z.array(
    z.object({
      source: z.string(),
      type: z.string(),
      subject: z.nullable(z.string()),
      server: z.nullable(z.string()),
      project: z.nullable(z.string()),
      state: z.enum(['fine', 'failed', 'late', 'unknown']),
      why: z.nullable(z.string()),
      fact: z.nullable(
        z.object({
          time: moment(),
          receivedAt: moment(),
          outcome: z.enum(['ok', 'failed', 'skipped']),
          text: z.nullable(z.string()),
          data: z.record(z.string(), z.unknown()),
        }),
      ),
    }),
  ),
});

type Fits<Given extends Read, Read> = Given;
/** Does not compile when pulse's contract no longer gives what the console reads. */
export type GivenByPulse = Fits<Pulse['GET /api/state'][200], z.input<typeof stateSchema>>;

/** Why pulse gave nothing the last time that it was asked. null when it did. */
export const troubleSchema = z.nullable(z.enum(['no-key', 'no-answer', 'refused', 'unexpected']));

/** What `GET /api/state` of the console answers. */
export const answerSchema = z.object({
  /** By the clock of the server, because that of the visitor can be wrong. */
  now: moment(),
  trouble: troubleSchema,
  /** When pulse gave the state below. */
  answeredAt: z.nullable(moment()),
  /** The last one that pulse gave. null when the console has had none since it started. */
  state: z.nullable(stateSchema),
  /** The last that pulse said of the sites. It has a time of its own, `checkedAt`. */
  // Optional, because during a deploy the page can be newer than the server.
  sites: z.optional(z.nullable(sitesSchema)),
});

export type State = z.infer<typeof stateSchema>;
export type Problem = State['problems'][number] | State['missed'][number];
export type Signal = State['signals'][number];
export type Answer = z.infer<typeof answerSchema>;
export type Trouble = NonNullable<Answer['trouble']>;
