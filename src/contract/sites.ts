// zod/mini, for the same reason as in state.ts.
import * as z from 'zod/mini';
import type { Pulse } from './others/pulse.ts';

const moment = () => z.iso.datetime();
const span = z.object({ from: moment(), until: z.nullable(moment()) });

/** What the console reads in an answer of pulse about the sites. */
export const sitesSchema = z.object({
  checkedAt: moment(),
  groups: z.array(z.object({ id: z.string(), name: z.string() })),
  sites: z.array(
    z.object({
      name: z.string(),
      address: z.nullable(z.string()),
      group: z.string(),
      state: z.enum(['up', 'down', 'unknown']),
      since: moment(),
      watchedFrom: moment(),
      outages: z.array(span),
    }),
  ),
  gaps: z.array(span),
});

type Fits<Given extends Read, Read> = Given;
/** Does not compile when pulse's contract no longer gives what the console reads. */
export type SitesGivenByPulse = Fits<Pulse['GET /api/sites'][200], z.input<typeof sitesSchema>>;

export type Sites = z.infer<typeof sitesSchema>;
export type SiteAnswer = Sites['sites'][number];
