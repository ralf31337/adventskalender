import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { DATA_DIR, FAKE_DATE, MAX_UPLOAD_BYTES, PORT, STATIC_DIR } from './config.ts';
import { initStore } from './store.ts';
import { userRoutes } from './routes/user.ts';
import { adminRoutes } from './routes/admin.ts';

const { secret } = await initStore();

const app = Fastify({ logger: true, trustProxy: true });

await app.register(cookie, { secret });
await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
await app.register(fastifyStatic, { root: STATIC_DIR, wildcard: false });
await app.register(userRoutes);
await app.register(adminRoutes);

app.setNotFoundHandler((request, reply) => {
  if (request.url.startsWith('/api/') || request.method !== 'GET') {
    return reply.code(404).send({ error: 'Nicht gefunden' });
  }
  return reply.sendFile('index.html');
});

app.log.info({ dataDir: DATA_DIR, staticDir: STATIC_DIR, fakeDate: FAKE_DATE }, 'starting Adventskalender');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: PORT, host: '0.0.0.0' });
