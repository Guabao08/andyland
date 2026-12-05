import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import express from 'express';
import { createServer as createViteServer, type ViteDevServer } from 'vite';
import { createApp, apiErrorHandler } from './app.js';
import { openStore } from './database.js';
import { openResearchStore } from './research-store.js';
import { ResearchWorker } from './research-worker.js';
import { ResearchController } from './research-controller.js';
import { readResearchCredential, researchProvider } from './credentials.js';
import { acquireWorkerLock } from './worker-lock.js';
import { createResearchProvider } from './research-provider.js';
import { createAnthropicResearchProvider } from './anthropic-research-provider.js';

const configuredPort = process.env.PORT ?? '4318';
if (!/^\d+$/u.test(configuredPort) || Number(configuredPort) < 1 || Number(configuredPort) > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}
const port = Number(configuredPort);
const root = fileURLToPath(new URL('../', import.meta.url));
const production = process.env.NODE_ENV === 'production';
const dist = resolve(root, 'dist');
if (production && !existsSync(resolve(dist, 'index.html'))) {
  throw new Error('Production frontend not found. Run npm run build before npm start.');
}
const dataDirectory = resolve(process.env.OAKSPAN_DATA_DIR || 'data');
const releaseWorkerLock = acquireWorkerLock(dataDirectory);
const store = openStore(dataDirectory);
const researchStore = openResearchStore(dataDirectory, { provider: researchProvider.id });
const worker = new ResearchWorker({
  store: researchStore,
  provider: researchProvider.id === 'anthropic' ? createAnthropicResearchProvider() : createResearchProvider(),
  getApiKey: async () => (await readResearchCredential()).apiKey,
  isPaused: () => store.state().settings.paused,
  excludedWebsites: () => store.state().prospects.map((prospect) => prospect.website),
});
const research = new ResearchController(researchStore, store, worker);
const app = createApp(store, port, research);
const server = createServer(app);
let vite: ViteDevServer | undefined;

if (production) {
  app.use(express.static(dist, { index: false, dotfiles: 'deny', maxAge: 0 }));
  app.get(/.*/, (_req, res) => { res.sendFile(resolve(dist, 'index.html')); });
} else {
  vite = await createViteServer({
    root,
    server: {
      middlewareMode: true,
      host: '127.0.0.1',
      allowedHosts: ['localhost', '127.0.0.1'],
      hmr: { server },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}
app.use(apiErrorHandler);

server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.on('error', (error) => {
  console.error(`Oakspan could not listen on 127.0.0.1:${port}: ${error.message}`);
  void shutdown();
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  worker.start();
  console.log(`Oakspan HQ listening at http://127.0.0.1:${port}`);
  console.log('Local research worker available; paid runs require a local API key and explicit run/schedule authorization. Outreach remains disabled.');
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const closed = Promise.withResolvers<void>();
  server.close(() => closed.resolve());
  server.closeIdleConnections();
  await worker.stop();
  await vite?.close();
  await closed.promise;
  researchStore.close();
  store.close();
  releaseWorkerLock();
}
process.once('SIGINT', () => { void shutdown(); });
process.once('SIGTERM', () => { void shutdown(); });
