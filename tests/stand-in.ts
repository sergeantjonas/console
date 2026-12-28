import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** A pulse of its own for a test, which can be told what to answer. */
export async function startPulse(key: string) {
  const pulse = {
    asked: 0,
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
    pulse.asked += 1;
    const isKnown = request.headers.authorization === `Bearer ${key}`;
    if (request.url !== '/api/state') response.statusCode = 404;
    else if (!isKnown) response.statusCode = 401;
    if (response.statusCode !== 200) response.end();
    else pulse.answer(response);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  pulse.address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return pulse;
}
