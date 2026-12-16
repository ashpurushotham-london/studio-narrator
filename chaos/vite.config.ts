import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handle, type ApiRequest } from './src/shared/api';
import { MemoryStore } from './src/shared/memoryStore';

/** Local stand-in for the Netlify function so `npm run dev` and `npm run preview` work without Netlify. */
function localApi(): Plugin {
  const store = new MemoryStore();
  const mount = (server: { middlewares: { use: (path: string, fn: (req: any, res: any) => void) => void } }) => {
    server.middlewares.use('/api/chaos', (req, res) => {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        res.end('{"error":"POST only"}');
        return;
      }
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c));
      req.on('end', async () => {
        try {
          const out = await handle(store, JSON.parse(raw) as ApiRequest, Date.now());
          res.statusCode = out.status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(out.json));
        } catch {
          res.statusCode = 400;
          res.end('{"error":"Bad request"}');
        }
      });
    });
  };
  return { name: 'chaos-local-api', configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  base: '/chaos/',
  plugins: [react(), tailwindcss(), localApi()],
  build: { chunkSizeWarningLimit: 900 },
  test: { environment: 'node' },
});
