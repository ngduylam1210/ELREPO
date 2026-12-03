import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApi } from './api.ts';

export function createNodeApi(env: NodeJS.ProcessEnv) {
  const api = createApi(env);
  return async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const response = await api(new Request(url, { method: req.method }));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
}
