import { readFileSync, readdirSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { defineConfig } from 'vite';

const client = resolve('dist');

export default defineConfig({
  publicDir: false,
  plugins: [{
    name: 'pine-worker-assets',
    resolveId(source) {
      if (source === 'virtual:pine-assets') return '\0' + source;
    },
    load(source) {
      if (source !== '\0virtual:pine-assets') return;
      const paths = readdirSync(client, { recursive: true, withFileTypes: true });
      const assets: Record<string, string> = {};
      for (const entry of paths) {
        if (!entry.isFile()) continue;
        const file = resolve(entry.parentPath, entry.name);
        const url = relative(client, file).split(sep).join('/');
        if (!url.startsWith('assets/') && url !== 'index.html') continue;
        assets['/' + url] = readFileSync(file).toString('base64');
      }
      return 'export default ' + JSON.stringify(assets);
    },
  }],
  build: {
    outDir: 'dist/server',
    emptyOutDir: true,
    target: 'es2022',
    lib: { entry: 'server/worker.ts', formats: ['es'], fileName: () => 'index.js' },
  },
});
