import type { FastifyInstance } from 'fastify';
import type { AdminStatus, AdminUser, Question, Settings } from '../../../shared/types.ts';
import {
  clearAdminCookie,
  hashPassword,
  isAdmin,
  requireAdmin,
  setAdminCookie,
  verifyPassword,
} from '../auth.ts';
import { listModels, OllamaError } from '../ollama.ts';
import {
  deleteUserById,
  getAdmin,
  getQuestions,
  getSettings,
  listUsers,
  paths,
  removeBackgroundFiles,
  resetUserById,
  saveBackground,
  setAdminPasswordHash,
  setUnlockAllById,
  updateSettings,
  writeJson,
} from '../store.ts';

const MIN_PASSWORD_LENGTH = 6;
const MAX_QUESTION_LENGTH = 5000;
const MAX_ANSWER_LENGTH = 5000;
const MAX_HINT_LENGTH = 20000;

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function passwordError(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
  }
  return null;
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/admin/status', async (request): Promise<AdminStatus> => ({
    passwordSet: (await getAdmin()) !== null,
    loggedIn: await isAdmin(request),
  }));

  app.post('/api/admin/setup', async (request, reply) => {
    if (await getAdmin()) return reply.code(409).send({ error: 'Das Passwort wurde bereits festgelegt.' });
    const { password } = (request.body ?? {}) as { password?: unknown };
    const error = passwordError(password);
    if (error) return reply.code(400).send({ error });
    const passwordHash = hashPassword(password as string);
    await setAdminPasswordHash(passwordHash);
    setAdminCookie(reply, passwordHash);
    return { ok: true };
  });

  app.post('/api/admin/login', async (request, reply) => {
    const admin = await getAdmin();
    if (!admin) return reply.code(409).send({ error: 'Es wurde noch kein Passwort festgelegt.' });
    const { password } = (request.body ?? {}) as { password?: unknown };
    if (typeof password !== 'string' || !verifyPassword(password, admin.passwordHash)) {
      return reply.code(401).send({ error: 'Falsches Passwort.' });
    }
    setAdminCookie(reply, admin.passwordHash);
    return { ok: true };
  });

  app.post('/api/admin/logout', async (_request, reply) => {
    clearAdminCookie(reply);
    return { ok: true };
  });

  app.register(async (protectedApp) => {
    protectedApp.addHook('preHandler', requireAdmin);

    protectedApp.post('/api/admin/password', async (request, reply) => {
      const admin = await getAdmin();
      const { current, next } = (request.body ?? {}) as { current?: unknown; next?: unknown };
      if (!admin || typeof current !== 'string' || !verifyPassword(current, admin.passwordHash)) {
        return reply.code(401).send({ error: 'Das aktuelle Passwort ist falsch.' });
      }
      const error = passwordError(next);
      if (error) return reply.code(400).send({ error });
      const passwordHash = hashPassword(next as string);
      await setAdminPasswordHash(passwordHash);
      setAdminCookie(reply, passwordHash);
      return { ok: true };
    });

    protectedApp.get('/api/admin/questions', async () => getQuestions());

    protectedApp.put('/api/admin/questions', async (request, reply) => {
      const body = request.body as unknown;
      if (!Array.isArray(body) || body.length !== 24) {
        return reply.code(400).send({ error: 'Es müssen genau 24 Fragen übergeben werden.' });
      }
      const questions: Question[] = [];
      for (let day = 1; day <= 24; day++) {
        const entry = body.find((q: { day?: unknown }) => q?.day === day) as Record<string, unknown> | undefined;
        const question = cleanText(entry?.question, MAX_QUESTION_LENGTH);
        const answer = cleanText(entry?.answer, MAX_ANSWER_LENGTH);
        const hint = entry?.hint === undefined ? '' : cleanText(entry.hint, MAX_HINT_LENGTH);
        if (question === null) {
          return reply.code(400).send({ error: `Türchen ${day}: Die Frage ist länger als ${MAX_QUESTION_LENGTH} Zeichen.` });
        }
        if (answer === null) {
          return reply.code(400).send({ error: `Türchen ${day}: Die Antwort ist länger als ${MAX_ANSWER_LENGTH} Zeichen.` });
        }
        if (hint === null) {
          return reply.code(400).send({ error: `Türchen ${day}: Der Hinweis ist länger als ${MAX_HINT_LENGTH} Zeichen.` });
        }
        if (!question || !answer) {
          return reply.code(400).send({ error: `Türchen ${day}: Frage und Antwort sind Pflicht.` });
        }
        questions.push(hint ? { day, question, answer, hint } : { day, question, answer });
      }
      await writeJson(paths.questions, questions);
      return questions;
    });

    protectedApp.get('/api/admin/settings', async () => getSettings());

    protectedApp.put('/api/admin/settings', async (request, reply) => {
      const body = (request.body ?? {}) as Partial<Record<keyof Settings, unknown>>;
      const ollamaHost = cleanText(body.ollamaHost, 255);
      const ollamaPort = Number(body.ollamaPort);
      const model = cleanText(body.model, 255);
      const persona = cleanText(body.persona, 5000);
      if (!ollamaHost || !Number.isInteger(ollamaPort) || ollamaPort < 1 || ollamaPort > 65535 || model === null || !persona) {
        return reply.code(400).send({ error: 'Ungültige Einstellungen.' });
      }
      return updateSettings((s) => ({ ...s, ollamaHost, ollamaPort, model, persona }));
    });

    protectedApp.get('/api/admin/models', async (request, reply) => {
      const query = request.query as { host?: string; port?: string };
      const settings = await getSettings();
      const host = query.host?.trim() || settings.ollamaHost;
      const port = Number(query.port) || settings.ollamaPort;
      try {
        return { models: await listModels(host, port) };
      } catch (error) {
        const message = error instanceof OllamaError ? error.message : (error as Error).message;
        return reply.code(502).send({ error: message });
      }
    });

    protectedApp.post('/api/admin/background', async (request, reply) => {
      const file = await request.file();
      if (!file) return reply.code(400).send({ error: 'Keine Datei hochgeladen.' });
      const ext = EXT_BY_MIME[file.mimetype];
      if (!ext) return reply.code(400).send({ error: 'Nur PNG, JPG oder WebP sind erlaubt.' });
      let data: Buffer;
      try {
        data = await file.toBuffer();
      } catch {
        return reply.code(413).send({ error: 'Die Datei ist größer als 10 MB.' });
      }
      const backgroundFile = await saveBackground(ext, data);
      await updateSettings((s) => ({ ...s, backgroundFile }));
      return { ok: true };
    });

    protectedApp.delete('/api/admin/background', async () => {
      await removeBackgroundFiles();
      await updateSettings(({ backgroundFile: _removed, ...rest }) => rest);
      return { ok: true };
    });

    protectedApp.get('/api/admin/users', async (): Promise<AdminUser[]> => {
      const users = await listUsers();
      return users
        .map(({ id, user }) => {
          const doors = Object.values(user.doors);
          const timestamps = doors.flatMap((d) => d.messages.map((m) => m.at));
          return {
            id,
            keyword: user.keyword,
            opened: doors.length,
            solved: doors.filter((d) => d.solved).length,
            unlockAll: Boolean(user.unlockAll),
            lastActivity: timestamps.sort().at(-1) ?? null,
          };
        })
        .sort((a, b) => a.keyword.localeCompare(b.keyword));
    });

    protectedApp.post('/api/admin/users/:id/reset', async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!(await listUsers()).some((u) => u.id === id)) return reply.code(404).send({ error: 'Unbekannter Benutzer.' });
      await resetUserById(id);
      return { ok: true };
    });

    protectedApp.put('/api/admin/users/:id/unlock-all', async (request, reply) => {
      const { id } = request.params as { id: string };
      const { unlockAll } = (request.body ?? {}) as { unlockAll?: unknown };
      if (typeof unlockAll !== 'boolean') return reply.code(400).send({ error: 'unlockAll muss true oder false sein.' });
      if (!(await listUsers()).some((u) => u.id === id)) return reply.code(404).send({ error: 'Unbekannter Benutzer.' });
      await setUnlockAllById(id, unlockAll);
      return { ok: true };
    });

    protectedApp.delete('/api/admin/users/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!(await listUsers()).some((u) => u.id === id)) return reply.code(404).send({ error: 'Unbekannter Benutzer.' });
      await deleteUserById(id);
      return { ok: true };
    });
  });
}
