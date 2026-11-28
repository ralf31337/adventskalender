import path from 'node:path';

export const PORT = Number(process.env.PORT ?? 3024);
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? '/data');
export const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? path.join(import.meta.dirname, 'public'));
export const FAKE_DATE = process.env.FAKE_DATE?.trim() || undefined;
/** URL prefix without trailing slash, e.g. "/adventskalender"; empty when served at the root. */
export const BASE_PATH = normalizeBasePath(process.env.BASE_PATH);
export const TIMEZONE = 'Europe/Berlin';
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function normalizeBasePath(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) return '';
  if (!/^[A-Za-z0-9._~\-/]+$/.test(trimmed)) throw new Error(`Invalid BASE_PATH: ${value}`);
  return `/${trimmed}`;
}
