// zod/mini, for the same reason as in state.ts.
import * as z from 'zod/mini';
import type { Pulse } from './others/pulse.ts';
import { troubleSchema } from './state.ts';

const moment = () => z.iso.datetime();
/** One for each step of time. null when nothing was measured. */
const list = () => z.array(z.nullable(z.number()));

export const periodSchema = z.enum(['day', 'week', 'month']);
export type Period = z.infer<typeof periodSchema>;

/** Point i is from this moment + i × stepSeconds on. Every list is equally long. */
const steps = { from: moment(), stepSeconds: z.number() };
/** The first moment with a number in the last 30 days. */
const since = z.nullable(moment());

const server = z.object({
  name: z.string(),
  since,
  memoryBytes: z.nullable(z.number()),
  diskBytes: z.nullable(z.number()),
  /** From 0 to 1, as every processor here. */
  processor: list(),
  processorHighest: list(),
  memoryUsedBytes: list(),
  memoryUsedBytesHighest: list(),
  diskUsedBytes: list(),
  receivedBytesPerSecond: list(),
  receivedBytesPerSecondHighest: list(),
  sentBytesPerSecond: list(),
  sentBytesPerSecondHighest: list(),
});
const project = z.object({
  name: z.string(),
  server: z.string(),
  since,
  memoryUsedBytes: list(),
  memoryUsedBytesHighest: list(),
  processor: list(),
  processorHighest: list(),
});
const site = z.object({ address: z.string(), since, answerMs: list() });

/** What the console reads in the answers of pulse. */
export const serversSchema = z.object({ ...steps, servers: z.array(server) });
export const projectsSchema = z.object({ ...steps, projects: z.array(project) });
export const answerTimesSchema = z.object({ ...steps, sites: z.array(site) });
export const latestSchema = z.object({
  servers: z.array(
    z.object({
      name: z.string(),
      processor: z.nullable(z.number()),
      receivedBytesPerSecond: z.nullable(z.number()),
      sentBytesPerSecond: z.nullable(z.number()),
    }),
  ),
  projects: z.array(
    z.object({ name: z.string(), server: z.string(), processor: z.nullable(z.number()) }),
  ),
  sites: z.array(z.object({ address: z.string(), answerMs: z.nullable(z.number()) })),
});
/** The memory of one container in the last 24 hours. */
export const containerSchema = z.object({
  ...steps,
  memoryLimitBytes: z.nullable(z.number()),
  memoryUsedBytes: list(),
  memoryUsedBytesHighest: list(),
});
/** Deploys and jobs of the last 30 days, the newest first. */
export const runsSchema = z.object({
  runs: z.array(
    z.object({
      source: z.string(),
      type: z.string(),
      subject: z.string(),
      server: z.nullable(z.string()),
      time: moment(),
      outcome: z.enum(['ok', 'failed', 'skipped']),
      text: z.nullable(z.string()),
      deployNumber: z.nullable(z.number()),
      databases: z.nullable(z.array(z.record(z.string(), z.unknown()))),
    }),
  ),
});

type Fits<Given extends Read, Read> = Given;
/** These do not compile when pulse's contract no longer gives what the console reads. */
export type ServersGivenByPulse = Fits<
  Pulse['GET /api/numbers/servers'][200],
  z.input<typeof serversSchema>
>;
export type ProjectsGivenByPulse = Fits<
  Pulse['GET /api/numbers/projects'][200],
  z.input<typeof projectsSchema>
>;
export type AnswerTimesGivenByPulse = Fits<
  Pulse['GET /api/numbers/sites'][200],
  z.input<typeof answerTimesSchema>
>;
export type LatestGivenByPulse = Fits<
  Pulse['GET /api/numbers/now'][200],
  z.input<typeof latestSchema>
>;
export type ContainerGivenByPulse = Fits<
  Pulse['GET /api/numbers/container'][200],
  z.input<typeof containerSchema>
>;
export type RunsGivenByPulse = Fits<Pulse['GET /api/runs'][200], z.input<typeof runsSchema>>;

/** Beside the last that pulse gave: why it gave nothing the last time, and how old it then is. */
const kept = { trouble: troubleSchema, answeredAt: z.nullable(moment()) };

/** What `GET /api/numbers` of the console answers: all graphs of a period, on the same steps. */
export const numbersSchema = z.object({
  ...kept,
  period: periodSchema,
  graphs: z.nullable(
    z.object({
      ...steps,
      servers: z.array(server),
      projects: z.array(project),
      sites: z.array(site),
    }),
  ),
  /** Always of a month, because a disk fills up slowly. */
  disks: z.nullable(
    z.object({
      ...steps,
      servers: z.array(z.object({ name: z.string(), since, diskUsedBytes: list() })),
    }),
  ),
});
/** What `GET /api/numbers/now` of the console answers. */
export const nowSchema = z.object({ ...kept, latest: z.nullable(latestSchema) });
/** What `GET /api/runs` of the console answers. */
export const runsAnswerSchema = z.object({
  ...kept,
  runs: z.nullable(runsSchema.shape.runs),
});

export type Numbers = z.infer<typeof numbersSchema>;
export type Graphs = NonNullable<Numbers['graphs']>;
export type Disks = NonNullable<Numbers['disks']>;
export type Latest = z.infer<typeof latestSchema>;
export type NowAnswer = z.infer<typeof nowSchema>;
export type RunsAnswer = z.infer<typeof runsAnswerSchema>;
export type Run = NonNullable<RunsAnswer['runs']>[number];
