import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { DATA_DIR, FAKE_DATE, MAX_UPLOAD_BYTES, PORT, STATIC_DIR } from './config.ts';
import { initStore } from './store.ts';
import { userRoutes } from './routes/user.ts';
import { adminRoutes } from './routes/admin.ts';

const { secret } = await initStore();

/**
 * The browser derives the base URL from its own location, so the app works at the root and below any
 * path, whether or not the reverse proxy strips the prefix. It must run before the asset tags.
 */
const BASE_SCRIPT = `<script>(function(){var p=location.pathname.replace(/\\/admin\\/?$/,'/');if(p.slice(-1)!=='/')p+='/';var b=document.createElement('base');b.href=p;document.head.prepend(b);})();</script>`;

const indexHtml = (await readFile(path.join(STATIC_DIR, 'index.html'), 'utf8')).replace(
  '<head>',
  `<head>\n    ${BASE_SCRIPT}`,
);

/** Drops any path prefix in front of /api/ and /assets/, whether or not the reverse proxy strips it. */
function stripPrefix(url: string): string {
  return url.match(/^\/[^?]*?(\/(?:api|assets)\/.*)$/)?.[1] ?? url;
}

const app = Fastify({ logger: true, trustProxy: true, rewriteUrl: (req) => stripPrefix(req.url ?? '/') });

await app.register(cookie, { secret });
await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
await app.register(fastifyStatic, {
  root: path.join(STATIC_DIR, 'assets'),
  prefix: '/assets/',
  wildcard: false,
});
await app.register(userRoutes);
await app.register(adminRoutes);

app.get('/healthz', async () => ({ ok: true }));

app.setNotFoundHandler((request, reply) => {
  const url = request.url.split('?')[0];
  if (request.method !== 'GET' || url.startsWith('/api/') || url.startsWith('/assets/')) {
    return reply.code(404).send({ error: 'Nicht gefunden' });
  }
  return reply.type('text/html; charset=utf-8').header('cache-control', 'no-cache').send(indexHtml);
});

app.log.info({ dataDir: DATA_DIR, staticDir: STATIC_DIR, fakeDate: FAKE_DATE }, 'starting Adventskalender');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: PORT, host: '0.0.0.0' });
