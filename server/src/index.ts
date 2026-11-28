import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { BASE_PATH, DATA_DIR, FAKE_DATE, MAX_UPLOAD_BYTES, PORT, STATIC_DIR } from './config.ts';
import { initStore } from './store.ts';
import { userRoutes } from './routes/user.ts';
import { adminRoutes } from './routes/admin.ts';

const { secret } = await initStore();

const indexHtml = (await readFile(path.join(STATIC_DIR, 'index.html'), 'utf8')).replace(
  '<head>',
  `<head>\n    <base href="${BASE_PATH}/" />`,
);

const app = Fastify({ logger: true, trustProxy: true });

await app.register(cookie, { secret });
await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
await app.register(fastifyStatic, {
  root: path.join(STATIC_DIR, 'assets'),
  prefix: `${BASE_PATH}/assets/`,
  wildcard: false,
});
await app.register(userRoutes, { prefix: BASE_PATH });
await app.register(adminRoutes, { prefix: BASE_PATH });

app.get('/healthz', async () => ({ ok: true }));

if (BASE_PATH) {
  app.get('/', (_request, reply) => reply.redirect(`${BASE_PATH}/`));
  app.get(BASE_PATH, (_request, reply) => reply.redirect(`${BASE_PATH}/`));
}

app.setNotFoundHandler((request, reply) => {
  const url = request.url.split('?')[0];
  const inApp = url === `${BASE_PATH}/` || url.startsWith(`${BASE_PATH}/`);
  if (request.method !== 'GET' || !inApp || url.startsWith(`${BASE_PATH}/api/`)) {
    return reply.code(404).send({ error: 'Nicht gefunden' });
  }
  return reply.type('text/html; charset=utf-8').header('cache-control', 'no-cache').send(indexHtml);
});

app.log.info({ dataDir: DATA_DIR, staticDir: STATIC_DIR, basePath: BASE_PATH || '/', fakeDate: FAKE_DATE }, 'starting Adventskalender');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: PORT, host: '0.0.0.0' });
