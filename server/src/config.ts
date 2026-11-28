import path from 'node:path';

export const PORT = Number(process.env.PORT ?? 3024);
export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? '/data');
export const STATIC_DIR = path.resolve(process.env.STATIC_DIR ?? path.join(import.meta.dirname, 'public'));
export const FAKE_DATE = process.env.FAKE_DATE?.trim() || undefined;
export const TIMEZONE = 'Europe/Berlin';
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
