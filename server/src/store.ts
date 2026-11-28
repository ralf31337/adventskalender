import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import type { ChatMessage, Question, Settings } from '../../shared/types.ts';
import { DATA_DIR } from './config.ts';
import { DEFAULT_QUESTIONS } from './defaults.ts';
import { DEFAULT_PERSONA } from './ollama.ts';

export interface DoorProgress {
  openedAt: string;
  solved: boolean;
  solvedAt?: string;
  messages: ChatMessage[];
}

export interface UserRecord {
  keyword: string;
  createdAt: string;
  unlockAll?: boolean;
  doors: Record<string, DoorProgress>;
}

export interface AdminRecord {
  passwordHash: string;
}

export const paths = {
  questions: path.join(DATA_DIR, 'questions.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
  admin: path.join(DATA_DIR, 'admin.json'),
  secret: path.join(DATA_DIR, 'secret'),
  uploads: path.join(DATA_DIR, 'uploads'),
  users: path.join(DATA_DIR, 'users'),
};

const DEFAULT_SETTINGS: Settings = {
  ollamaHost: 'host.docker.internal',
  ollamaPort: 11434,
  model: '',
  persona: DEFAULT_PERSONA,
};

const queues = new Map<string, Promise<unknown>>();

function serialized<T>(file: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(file) ?? Promise.resolve();
  const next = previous.then(task, task);
  queues.set(
    file,
    next.catch(() => undefined),
  );
  return next;
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeAtomic(file: string, data: string | Buffer): Promise<void> {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

export function writeJson(file: string, data: unknown): Promise<void> {
  return serialized(file, () => writeAtomic(file, JSON.stringify(data, null, 2)));
}

export function updateJson<T>(file: string, fallback: T, mutate: (value: T) => T | void): Promise<T> {
  return serialized(file, async () => {
    const current = await readJson(file, fallback);
    const result = (mutate(current) as T | undefined) ?? current;
    await writeAtomic(file, JSON.stringify(result, null, 2));
    return result;
  });
}

export async function initStore(): Promise<{ secret: string }> {
  await fs.mkdir(paths.users, { recursive: true });
  await fs.mkdir(paths.uploads, { recursive: true });
  if (!(await exists(paths.questions))) await writeJson(paths.questions, DEFAULT_QUESTIONS);
  if (!(await exists(paths.settings))) await writeJson(paths.settings, DEFAULT_SETTINGS);
  if (!(await exists(paths.secret))) {
    await writeAtomic(paths.secret, crypto.randomBytes(48).toString('hex'));
  }
  const secret = (await fs.readFile(paths.secret, 'utf8')).trim();
  return { secret };
}

export async function getQuestions(): Promise<Question[]> {
  return readJson(paths.questions, DEFAULT_QUESTIONS);
}

export async function getQuestion(day: number): Promise<Question | undefined> {
  return (await getQuestions()).find((q) => q.day === day);
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await readJson<Partial<Settings>>(paths.settings, {})) };
}

export function updateSettings(mutate: (settings: Settings) => Settings | void): Promise<Settings> {
  return updateJson<Settings>(paths.settings, DEFAULT_SETTINGS, (current) => mutate({ ...DEFAULT_SETTINGS, ...current }));
}

export function normalizeKeyword(keyword: string): string {
  return keyword.trim().toLowerCase();
}

export function userId(keyword: string): string {
  return crypto.createHash('sha256').update(normalizeKeyword(keyword)).digest('hex').slice(0, 24);
}

function userFile(id: string): string {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('Invalid user id');
  return path.join(paths.users, `${id}.json`);
}

function emptyUser(keyword: string): UserRecord {
  return { keyword, createdAt: new Date().toISOString(), doors: {} };
}

export async function getUser(keyword: string): Promise<UserRecord> {
  return readJson(userFile(userId(keyword)), emptyUser(keyword));
}

export async function ensureUser(keyword: string): Promise<UserRecord> {
  const file = userFile(userId(keyword));
  if (await exists(file)) return getUser(keyword);
  return updateJson<UserRecord>(file, emptyUser(keyword), () => undefined);
}

export function updateUser(keyword: string, mutate: (user: UserRecord) => UserRecord | void): Promise<UserRecord> {
  return updateJson(userFile(userId(keyword)), emptyUser(keyword), mutate);
}

export async function listUsers(): Promise<Array<{ id: string; user: UserRecord }>> {
  const files = (await fs.readdir(paths.users)).filter((f) => f.endsWith('.json'));
  const users = await Promise.all(
    files.map(async (f) => {
      const id = f.replace(/\.json$/, '');
      return { id, user: await readJson<UserRecord | null>(path.join(paths.users, f), null) };
    }),
  );
  return users.filter((u): u is { id: string; user: UserRecord } => u.user !== null);
}

export function resetUserById(id: string): Promise<UserRecord> {
  return updateJson<UserRecord>(userFile(id), emptyUser(''), (user) => {
    user.doors = {};
  });
}

export function setUnlockAllById(id: string, unlockAll: boolean): Promise<UserRecord> {
  return updateJson<UserRecord>(userFile(id), emptyUser(''), (user) => {
    user.unlockAll = unlockAll;
  });
}

export async function deleteUserById(id: string): Promise<void> {
  await serialized(userFile(id), () => fs.rm(userFile(id), { force: true }));
}

export async function getAdmin(): Promise<AdminRecord | null> {
  return readJson<AdminRecord | null>(paths.admin, null);
}

export function setAdminPasswordHash(passwordHash: string): Promise<void> {
  return writeJson(paths.admin, { passwordHash } satisfies AdminRecord);
}

export async function saveBackground(ext: string, data: Buffer): Promise<string> {
  const fileName = `background.${ext}`;
  await removeBackgroundFiles();
  await writeAtomic(path.join(paths.uploads, fileName), data);
  return fileName;
}

export async function removeBackgroundFiles(): Promise<void> {
  const files = await fs.readdir(paths.uploads);
  await Promise.all(
    files.filter((f) => f.startsWith('background.')).map((f) => fs.rm(path.join(paths.uploads, f), { force: true })),
  );
}
