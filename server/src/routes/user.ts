import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { CalendarResponse, ChatMessage, ChatResponse, DoorDetail } from '../../../shared/types.ts';
import { clearUserCookie, getUserKeyword, setUserCookie } from '../auth.ts';
import { isUnlocked, isValidDay, today } from '../calendar.ts';
import { chatTurn, isExactAnswer, OllamaError } from '../ollama.ts';
import {
  ensureUser,
  getQuestion,
  getSettings,
  getUser,
  normalizeKeyword,
  paths,
  updateUser,
  type UserRecord,
} from '../store.ts';

const MAX_MESSAGE_LENGTH = 1000;

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
};

function requireUser(request: FastifyRequest, reply: FastifyReply): string | null {
  const keyword = getUserKeyword(request);
  if (!keyword) {
    void reply.code(401).send({ error: 'Bitte zuerst ein Schlüsselwort eingeben.' });
    return null;
  }
  return keyword;
}

function parseDay(request: FastifyRequest, reply: FastifyReply, user: UserRecord): number | null {
  const day = Number((request.params as { day: string }).day);
  if (!isValidDay(day)) {
    void reply.code(404).send({ error: 'Dieses Türchen gibt es nicht.' });
    return null;
  }
  if (!user.unlockAll && !isUnlocked(day)) {
    void reply.code(403).send({ error: 'Dieses Türchen ist noch verschlossen. Geduld, kleiner Wichtel!' });
    return null;
  }
  return day;
}

function message(role: ChatMessage['role'], content: string): ChatMessage {
  return { role, content, at: new Date().toISOString() };
}

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/login', async (request, reply) => {
    const raw = (request.body as { keyword?: unknown } | undefined)?.keyword;
    const keyword = typeof raw === 'string' ? normalizeKeyword(raw) : '';
    if (keyword.length < 1 || keyword.length > 64) {
      return reply.code(400).send({ error: 'Das Schlüsselwort muss 1 bis 64 Zeichen lang sein.' });
    }
    await ensureUser(keyword);
    setUserCookie(reply, keyword);
    return { keyword };
  });

  app.post('/api/logout', async (_request, reply) => {
    clearUserCookie(reply);
    return { ok: true };
  });

  app.get('/api/me', async (request, reply) => {
    const keyword = requireUser(request, reply);
    if (!keyword) return reply;
    return { keyword };
  });

  app.get('/api/calendar', async (request, reply): Promise<CalendarResponse | FastifyReply> => {
    const keyword = requireUser(request, reply);
    if (!keyword) return reply;
    const [user, settings] = await Promise.all([getUser(keyword), getSettings()]);
    const now = today();
    let backgroundVersion: string | null = null;
    if (settings.backgroundFile) {
      try {
        backgroundVersion = String((await stat(path.join(paths.uploads, settings.backgroundFile))).mtimeMs);
      } catch {
        backgroundVersion = null;
      }
    }
    return {
      keyword,
      today: now.iso,
      hasBackground: backgroundVersion !== null,
      backgroundVersion,
      doors: Array.from({ length: 24 }, (_, i) => {
        const day = i + 1;
        const progress = user.doors[day];
        return {
          day,
          unlocked: Boolean(user.unlockAll) || isUnlocked(day, now),
          opened: Boolean(progress),
          solved: Boolean(progress?.solved),
        };
      }),
    };
  });

  app.post('/api/doors/:day/open', async (request, reply): Promise<DoorDetail | FastifyReply> => {
    const keyword = requireUser(request, reply);
    if (!keyword) return reply;
    let user = await getUser(keyword);
    const day = parseDay(request, reply, user);
    if (!day) return reply;
    const question = await getQuestion(day);
    if (!question) return reply.code(404).send({ error: 'Für dieses Türchen gibt es keine Frage.' });

    if (!user.doors[day]) {
      let opening: string;
      try {
        opening = (await chatTurn(await getSettings(), question, [], false)).reply;
      } catch (error) {
        request.log.warn({ err: error }, 'opening message failed');
        opening = `Hallo! Ich bin Flocke, dein Weihnachtswichtel. Hinter Türchen ${day} wartet diese Frage auf dich:\n\n${question.question}\n\nWas meinst du?`;
      }
      user = await updateUser(keyword, (u) => {
        u.doors[day] ??= { openedAt: new Date().toISOString(), solved: false, messages: [message('assistant', opening)] };
      });
    }
    const progress = user.doors[day];
    return { day, question: question.question, solved: progress.solved, messages: progress.messages };
  });

  app.post('/api/doors/:day/chat', async (request, reply): Promise<ChatResponse | FastifyReply> => {
    const keyword = requireUser(request, reply);
    if (!keyword) return reply;
    const user = await getUser(keyword);
    const day = parseDay(request, reply, user);
    if (!day) return reply;
    const raw = (request.body as { message?: unknown } | undefined)?.message;
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text || text.length > MAX_MESSAGE_LENGTH) {
      return reply.code(400).send({ error: `Die Nachricht muss 1 bis ${MAX_MESSAGE_LENGTH} Zeichen lang sein.` });
    }
    const question = await getQuestion(day);
    if (!question) return reply.code(404).send({ error: 'Für dieses Türchen gibt es keine Frage.' });

    const progress = user.doors[day];
    if (!progress) return reply.code(409).send({ error: 'Bitte das Türchen zuerst öffnen.' });

    const wasSolved = progress.solved;
    const exactMatch = !wasSolved && isExactAnswer(text, question.answer);
    const userMessage = message('user', text);

    let turn: { reply: string; solved: boolean };
    try {
      turn = await chatTurn(await getSettings(), question, [...progress.messages, userMessage], wasSolved);
    } catch (error) {
      if (!exactMatch) {
        request.log.warn({ err: error }, 'chat turn failed');
        const detail = error instanceof OllamaError ? error.message : 'Unbekannter Fehler';
        return reply.code(502).send({ error: `Flocke ist gerade nicht erreichbar (${detail}). Versuch es gleich nochmal!` });
      }
      turn = { reply: 'Richtig! Wunderbar, du hast das Rätsel gelöst! ❄️', solved: true };
    }

    const solved = wasSolved || exactMatch || turn.solved;
    const assistantMessage = message('assistant', turn.reply);
    await updateUser(keyword, (u) => {
      const door = u.doors[day];
      if (!door) return;
      door.messages.push(userMessage, assistantMessage);
      if (solved && !door.solved) {
        door.solved = true;
        door.solvedAt = assistantMessage.at;
      }
    });
    return { reply: assistantMessage, userMessage, solved, justSolved: solved && !wasSolved };
  });

  app.get('/api/background', async (_request, reply) => {
    const { backgroundFile } = await getSettings();
    const ext = backgroundFile?.split('.').pop() ?? '';
    if (!backgroundFile || !MIME_BY_EXT[ext]) return reply.code(404).send({ error: 'Kein Hintergrund' });
    const file = path.join(paths.uploads, backgroundFile);
    try {
      await stat(file);
    } catch {
      return reply.code(404).send({ error: 'Kein Hintergrund' });
    }
    return reply.type(MIME_BY_EXT[ext]).header('cache-control', 'public, max-age=31536000, immutable').send(createReadStream(file));
  });
}
