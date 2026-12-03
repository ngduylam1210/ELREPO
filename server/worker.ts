import assets from 'virtual:pine-assets';
import { createApi } from './api.ts';

const mime: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8',
};
const documentPaths = /^\/(?:explore|rankings|trending|saved|recent|repo\/[a-z\d_.-]+\/[a-z\d_.-]+)?\/?$/i;
let api: ReturnType<typeof createApi> | undefined;

export default {
  fetch(request: Request, env: NodeJS.ProcessEnv): Response | Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      api ??= createApi(env, (input, options) => fetch(input, options), false);
      return api(request);
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const path = documentPaths.test(pathname) ? '/index.html' : pathname;
    const asset = Object.hasOwn(assets, path) ? assets[path] : undefined;
    if (!asset) return new Response(null, { status: 404 });
    const extension = path.split('.').at(-1) ?? '';
    const headers = {
      'Content-Type': mime[extension] ?? 'application/octet-stream',
      'Cache-Control': path === '/index.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    };
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(asset), char => char.charCodeAt(0)), { headers });
  },
};
