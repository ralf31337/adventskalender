import { FAKE_DATE, TIMEZONE } from './config.ts';

export interface Today {
  iso: string;
  year: number;
  month: number;
  day: number;
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function today(): Today {
  const iso = FAKE_DATE && /^\d{4}-\d{2}-\d{2}$/.test(FAKE_DATE) ? FAKE_DATE : formatter.format(new Date());
  const [year, month, day] = iso.split('-').map(Number);
  return { iso, year, month, day };
}

export function isUnlocked(door: number, now: Today = today()): boolean {
  return now.month === 12 && now.day >= door;
}

export function isValidDay(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 24;
}
