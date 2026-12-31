/**
 * Date helpers that work in the device's local timezone.
 *
 * Entries are stored as full ISO timestamps (UTC). Anything that asks
 * "which day is this?" must convert to the local calendar date first,
 * otherwise logs made after local midnight but before UTC midnight
 * (00:00–05:30 in India) land on the previous day.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local calendar date (YYYY-MM-DD) of a Date. */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today's local calendar date (YYYY-MM-DD). */
export function getLocalDateISO(): string {
  return formatLocalDate(new Date());
}

/**
 * Local calendar date of a stored timestamp. Accepts full ISO strings,
 * SQLite "YYYY-MM-DD HH:MM:SS" strings, and plain "YYYY-MM-DD" dates
 * (returned unchanged). Returns null for missing or invalid input.
 */
export function toLocalDateISO(value?: string | null): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (isNaN(d.getTime())) return null;
  return formatLocalDate(d);
}

/** True when the stored timestamp falls on the given local date. */
export function isOnLocalDate(value: string | null | undefined, dateISO: string): boolean {
  return toLocalDateISO(value) === dateISO;
}

/**
 * Timestamp to store for an entry logged against a past local date.
 * Uses local noon so the date survives any timezone conversion.
 */
export function localDateToEntryTimestamp(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
}

/** Parses YYYY-MM-DD as a local-midnight Date. */
export function parseLocalDate(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(dateISO: string, days: number): string {
  const d = parseLocalDate(dateISO);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

/** Whole calendar days from a to b (b - a). DST-safe. */
export function diffDays(aISO: string, bISO: string): number {
  const [ay, am, ad] = aISO.split('-').map(Number);
  const [by, bm, bd] = bISO.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY_MS);
}
