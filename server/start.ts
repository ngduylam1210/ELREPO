import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createNodeApi } from './node-api.ts';

const root = resolve('dist');
const api = createNodeApi(process.env);
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const port = Number(process.env.PORT || 4173);
const index = resolve(root, 'index.html');

await stat(index).catch(() => {
  console.error('Không tìm thấy bản dựng. Hãy chạy npm run build trước.');
  process.exit(1);
});

createServer(async (req, res) => {
  if (req.url?.startsWith('/api/')) return api(req, res);
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    const path = decodeURIComponent(new URL(req.url || '/', 'http://local').pathname);
    if (path.startsWith('/server/') || path.startsWith('/.openai/')) {
      res.writeHead(404).end();
      return;
    }
    const file = resolve(root, '.' + path);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const exists = file !== root && await stat(file).then(info => info.isFile()).catch(() => false);
    if (!exists && extname(path) && !/^\/repo\/[a-z\d_.-]+\/[a-z\d_.-]+\/?$/i.test(path)) {
      res.writeHead(404).end();
      return;
    }
    const selected = exists ? file : index;
    res.writeHead(200, {
      'Content-Type': contentTypes[extname(selected)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': selected.includes(sep + 'assets' + sep) ? 'public, max-age=3600' : 'no-cache',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(selected).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(400).end();
  }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log('ELREPO · http://localhost:' + port));
