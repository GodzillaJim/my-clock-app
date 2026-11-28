/**
 * Calendar days as the app files them: `YYYY-MM-DD` in the user's local
 * timezone. Every day key (sessions, plans, daily history, challenges, "today")
 * comes from `localDate`. Never build one with `toISOString()`: that is the UTC
 * date, which puts an evening session in California under tomorrow.
 *
 * No imports, so the main process (repositories, migrations) shares it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

const parts = (date: string): [number, number, number] => {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
};

/** The local calendar date of `time` (epoch ms or a Date), today by default. */
export function localDate(time: number | Date = Date.now()): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight at the start of `date`. */
export function startOfLocalDay(date: string): Date {
  const [y, m, d] = parts(date);
  return new Date(y, m - 1, d);
}

/**
 * `date` moved by `days` calendar days. Pure calendar arithmetic (done on a UTC
 * clock, where every day is 24 hours), so daylight saving changes can't skip
 * or repeat a day.
 */
export function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}
