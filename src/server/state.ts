import type { Server } from '@vyoh/server';
import { answerSchema } from '../contract/state.ts';
import { askPulse, type PulseOptions } from './pulse.ts';

const PULSE = 'https://pulse.vyoh.gg';
const EVERY_MS = 60_000;

/** What pulse says, for the page. The key stays here. */
export const state = (given?: PulseOptions) => async (app: Server) => {
  const { deployNumber, isCheck, hasExampleSecrets } = app.deployment;
  const key = hasExampleSecrets ? null : process.env.PULSE_KEY || null;
  const options = given ?? { address: PULSE, key };
  const closing = new AbortController();
  const ask = askPulse(options, app.log, closing.signal);
  app.addHook('onClose', async () => closing.abort());

  app.get('/state', { schema: { response: { 200: answerSchema } } }, async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return ask();
  });

  // Also without a visitor. When pulse goes away at night, the page then shows how
  // things were right before that, and not at the last visit.
  if (deployNumber === null || isCheck || options.key === null) return;
  app.addHook('onReady', async () => {
    void ask();
    const timer = setInterval(ask, EVERY_MS);
    closing.signal.addEventListener('abort', () => clearInterval(timer));
  });
};
