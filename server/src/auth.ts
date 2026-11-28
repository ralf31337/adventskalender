import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { BASE_PATH } from './config.ts';
import { getAdmin, normalizeKeyword } from './store.ts';

const USER_COOKIE = 'ak_user';
const ADMIN_COOKIE = 'ak_admin';
const USER_MAX_AGE_S = 60 * 24 * 60 * 60;
const ADMIN_MAX_AGE_S = 7 * 24 * 60 * 60;
const COOKIE_PATH = `${BASE_PATH}/`;

const cookieOptions = {
  path: COOKIE_PATH,
  httpOnly: true,
  sameSite: 'lax' as const,
  signed: true,
};

function readSigned(request: FastifyRequest, name: string): string | null {
  const raw = request.cookies[name];
  if (!raw) return null;
  const result = request.unsignCookie(raw);
  return result.valid ? result.value : null;
}

export function getUserKeyword(request: FastifyRequest): string | null {
  const value = readSigned(request, USER_COOKIE);
  return value ? normalizeKeyword(value) : null;
}

export function setUserCookie(reply: FastifyReply, keyword: string): void {
  reply.setCookie(USER_COOKIE, keyword, { ...cookieOptions, maxAge: USER_MAX_AGE_S });
}

export function clearUserCookie(reply: FastifyReply): void {
  reply.clearCookie(USER_COOKIE, { path: COOKIE_PATH });
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

/** Ties admin sessions to the current password, so changing it logs out other sessions. */
function passwordFingerprint(passwordHash: string): string {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
}

export function setAdminCookie(reply: FastifyReply, passwordHash: string): void {
  const expires = Date.now() + ADMIN_MAX_AGE_S * 1000;
  reply.setCookie(ADMIN_COOKIE, `${expires}.${passwordFingerprint(passwordHash)}`, {
    ...cookieOptions,
    maxAge: ADMIN_MAX_AGE_S,
  });
}

export function clearAdminCookie(reply: FastifyReply): void {
  reply.clearCookie(ADMIN_COOKIE, { path: COOKIE_PATH });
}

export async function isAdmin(request: FastifyRequest): Promise<boolean> {
  const value = readSigned(request, ADMIN_COOKIE);
  if (!value) return false;
  const admin = await getAdmin();
  if (!admin) return false;
  const [expires, fingerprint] = value.split('.');
  return Number(expires) > Date.now() && fingerprint === passwordFingerprint(admin.passwordHash);
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!(await isAdmin(request))) {
    await reply.code(401).send({ error: 'Nicht angemeldet' });
  }
}
