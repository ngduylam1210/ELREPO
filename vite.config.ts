import { defineConfig, loadEnv } from 'vite';
import { createNodeApi } from './server/node-api.ts';

export default defineConfig(({ mode }) => ({
  plugins: [{
    name: 'pine-api',
    configureServer(server) {
      const api = createNodeApi({ ...loadEnv(mode, process.cwd(), ''), ...process.env });
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/api/')) void api(req, res);
        else next();
      });
    },
  }],
}));
