import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** A pulse of its own for a test, which can be told what to answer. */
export async function startPulse(key: string) {
  const pulse = {
    asked: 0,
    /** What `/api/sites` answers. null is a 503, as before the first check, and "hangs" no answer at all. */
    sites: null as unknown,
    /** What `/api/facts` answers, and what it was asked. null is a 500. */
    facts: null as unknown,
    askedFor: [] as string[],
    /** What each address of the numbers and the runs answers. One that is missing is a 503. */
    numbers: {} as Record<string, unknown>,
    answer: (response: ServerResponse): void => void response.end(),
    json: (body: unknown) => {
      pulse.answer = (response) => {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(body));
      };
    },
    address: '',
    stop: async () => {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
    },
  };
  const server = createServer((request, response) => {
    const isKnown = request.headers.authorization === `Bearer ${key}`;
    if (request.url === '/api/sites' && isKnown) {
      if (pulse.sites === 'hangs') return;
      response.writeHead(pulse.sites ? 200 : 503, { 'content-type': 'application/json' });
      response.end(JSON.stringify(pulse.sites));
      return;
    }
    if (request.url?.startsWith('/api/facts?') && isKnown) {
      pulse.askedFor.push(request.url);
      response.writeHead(pulse.facts ? 200 : 500, { 'content-type': 'application/json' });
      response.end(JSON.stringify(pulse.facts));
      return;
    }
    if (/^\/api\/(numbers|runs)/.test(request.url ?? '') && isKnown) {
      pulse.askedFor.push(request.url ?? '');
      const answer = pulse.numbers[request.url ?? ''];
      response.writeHead(answer ? 200 : 503, { 'content-type': 'application/json' });
      response.end(JSON.stringify(answer ?? {}));
      return;
    }
    if (request.url === '/api/state') pulse.asked += 1;
    if (request.url !== '/api/state') response.statusCode = 404;
    else if (!isKnown) response.statusCode = 401;
    if (response.statusCode !== 200) response.end();
    else pulse.answer(response);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  pulse.address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return pulse;
}
