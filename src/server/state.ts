import { Refusal, type Server } from '@vyoh/server';
import * as z from 'zod/mini';
import { historySchema, signalSchema } from '../contract/history.ts';
import {
  containerSchema,
  nowSchema,
  numbersSchema,
  periodSchema,
  runsAnswerSchema,
} from '../contract/numbers.ts';
import { answerSchema } from '../contract/state.ts';
import { askPulse, type PulseOptions } from './pulse.ts';

const PULSE = 'https://pulse.vyoh.gg';
const EVERY_MS = 60_000;
/** Of these a gap of some minutes shows on no graph. */
const NUMBERS_EVERY_MS = 10 * 60_000;

/** Pulse is at fault and not this server, and asking again can help. */
const noAnswer = (text: string) => Object.assign(new Error(text), { statusCode: 503 });

/** What pulse says, for the page. The key stays here. */
export const state = (given?: PulseOptions) => async (app: Server) => {
  const { deployNumber, isCheck, hasExampleSecrets } = app.deployment;
  const key = hasExampleSecrets ? null : process.env.PULSE_KEY || null;
  const options = given ?? { address: PULSE, key };
  const closing = new AbortController();
  const pulse = askPulse(options, app.log, closing.signal);
  app.addHook('onClose', async () => closing.abort());

  app.get('/state', { schema: { response: { 200: answerSchema } } }, async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return pulse.state();
  });

  app.get(
    '/history',
    { schema: { querystring: signalSchema, response: { 200: historySchema } } },
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      try {
        return await pulse.history(request.query);
      } catch (error) {
        if (error instanceof Refusal) throw error;
        app.log.warn({ err: error }, 'pulse gives no history');
        throw noAnswer('Pulse gives no history.');
      }
    },
  );

  app.get(
    '/numbers',
    {
      schema: {
        querystring: z.object({ period: periodSchema }),
        response: { 200: numbersSchema },
      },
    },
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      return pulse.numbers(request.query.period);
    },
  );

  app.get('/numbers/now', { schema: { response: { 200: nowSchema } } }, async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return pulse.now();
  });

  app.get('/runs', { schema: { response: { 200: runsAnswerSchema } } }, async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return pulse.runs();
  });

  app.get(
    '/numbers/container',
    {
      schema: {
        querystring: z.object({ server: z.string(), name: z.string() }),
        response: { 200: containerSchema },
      },
    },
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      try {
        return await pulse.container(request.query.server, request.query.name);
      } catch (error) {
        if (error instanceof Refusal) throw error;
        app.log.warn({ err: error }, 'pulse gives no memory of a container');
        throw noAnswer('Pulse gives no numbers of this container.');
      }
    },
  );

  // Also without a visitor. When pulse goes away at night, the page then shows how
  // things were right before that, and not at the last visit.
  if (deployNumber === null || isCheck || options.key === null) return;
  app.addHook('onReady', async () => {
    const lookAtGraphs = () => Promise.all([pulse.numbers('day'), pulse.now(), pulse.runs()]);
    void pulse.state();
    void lookAtGraphs();
    const timers = [
      setInterval(pulse.state, EVERY_MS),
      setInterval(lookAtGraphs, NUMBERS_EVERY_MS),
    ];
    closing.signal.addEventListener('abort', () => timers.forEach(clearInterval));
  });
};
