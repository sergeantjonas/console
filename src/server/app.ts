import { type AppOptions, createServer, type Server } from '@vyoh/server';
import { en } from 'zod/locales';
import * as z from 'zod/mini';
import pkg from '../../package.json' with { type: 'json' };
import type { PulseOptions } from './pulse.ts';
import { state } from './state.ts';

// zod/mini has no texts of its own: without these, a refused request only
// hears "Invalid input".
z.config(en());

/** `pulse` is for a test, which has one of its own. */
export function buildApp({
  pulse,
  ...options
}: AppOptions & { pulse?: PulseOptions } = {}): Server {
  const app = createServer({
    name: pkg.name,
    toJsonSchema: (schema) => z.toJSONSchema(schema, { io: 'input' }),
    ...options,
  });
  app.register(state(pulse), { prefix: '/api' });
  return app;
}
