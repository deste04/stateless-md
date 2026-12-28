import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {POST} from './api/note.js';

// Su Vercel api/note.js è una funzione. In locale la esegue Vite.
const serveApi = ({middlewares}) => {
  middlewares.use('/api/note', async (req, res) => {
    if (req.method !== 'POST') return res.writeHead(405).end();
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const url = new URL(req.originalUrl, 'http://localhost');
    const response = await POST(new Request(url, {method: 'POST', body: Buffer.concat(chunks)}));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
};

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, import.meta.dirname, 'LINK_KEY');
  // Senza chiave si creerebbero link che poi non si aprono più
  if (!env.LINK_KEY) throw new Error('Manca LINK_KEY: vedi .env.example');
  process.env.LINK_KEY = env.LINK_KEY;
  return {plugins: [react(), {name: 'api', configureServer: serveApi, configurePreviewServer: serveApi}]};
});
