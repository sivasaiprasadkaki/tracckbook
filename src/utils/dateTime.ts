/**
 * TrackBook Canonical Timezone Utility (IST — Asia/Kolkata, UTC+05:30).
 *
 * Ensures 100% consistent date & time display, grouping, filtering, editing,
 * and exports across Mobile and Desktop devices regardless of the user's OS
 * or browser timezone settings (e.g. Windows laptops defaulting to PST/UTC).
 *
 * India Standard Time (Asia/Kolkata) is permanently UTC+05:30 with no DST.
 */

export const APP_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MINUTES = 330; // +05:30
export const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;

export interface ISTDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hours: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
  dateKey: string; // YYYY-MM-DD in IST
}

/**
 * Safely converts any Date, ISO string, or timestamp into a valid Date instance.
 */
export function toValidDateInstance(input: Date | string | number | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input;
  }
  const parsed = new Date(input);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Extracts deterministic IST (UTC+05:30) calendar & clock components from any UTC instant.
 */
export function getISTDateParts(input: Date | string | number = new Date()): ISTDateParts {
  const d = toValidDateInstance(input) || new Date();
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = shifted.getUTCSeconds();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hours, minutes, seconds, dateKey };
}

/**
 * Returns YYYY-MM-DD for a given Date/timestamp in IST.
 */
export function getISTDateKey(input: Date | string | number = new Date()): string {
  return getISTDateParts(input).dateKey;
}

/**
 * Creates a true UTC Date object from IST wall-clock components (month is 1-12).
 */
export function createISTDate(
  year: number,
  month1Based: number,
  day: number,
  hours: number = 0,
  minutes: number = 0,
  seconds: number = 0,
  ms: number = 0
): Date {
  const utcMs = Date.UTC(year, month1Based - 1, day, hours, minutes, seconds, ms) - IST_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Converts a Date/timestamp into "YYYY-MM-DDTHH:mm" in IST for <input type="datetime-local">.
 */
export function toISTDateTimeLocal(input: Date | string | number = new Date()): string {
  const { year, month, day, hours, minutes } = getISTDateParts(input);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Parses a "YYYY-MM-DDTHH:mm" (or "YYYY-MM-DDTHH:mm:ss") string explicitly as IST (+05:30),
 * returning the exact UTC Date instant independent of the browser/OS timezone.
 */
export function parseISTDateTimeLocal(val: string | Date | number): Date {
  if (val instanceof Date) return isNaN(val.getTime()) ? new Date() : val;
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  const trimmed = String(val || '').trim();
  if (!trimmed) return new Date();

  // If already has explicit timezone indicator (Z or +/-HH:MM), parse directly
  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? new Date() : d;
  }

  // Match YYYY-MM-DD[T ]HH:mm(:ss)?
  const match = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);
    const hours = match[4] !== undefined ? parseInt(match[4], 10) : 0;
    const minutes = match[5] !== undefined ? parseInt(match[5], 10) : 0;
    const seconds = match[6] !== undefined ? parseInt(match[6], 10) : 0;
    const d = createISTDate(year, month, day, hours, minutes, seconds);
    if (!isNaN(d.getTime())) return d;
  }

  const fallback = new Date(trimmed);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

/**
 * Formats a date in IST using Intl locale formatting.
 */
export function formatISTDate(
  dateVal: any,
  options?: Intl.DateTimeFormatOptions,
  locales: string = 'en-IN'
): string {
  const d = toValidDateInstance(dateVal);
  if (!d) return 'N/A';
  try {
    return d.toLocaleDateString(locales, { timeZone: APP_TIMEZONE, ...options });
  } catch {
    const p = getISTDateParts(d);
    return `${String(p.day).padStart(2, '0')}/${String(p.month).padStart(2, '0')}/${p.year}`;
  }
}

/**
 * Formats a time in IST using Intl locale formatting.
 */
export function formatISTTime(
  dateVal: any,
  options?: Intl.DateTimeFormatOptions,
  locales: string = 'en-IN'
): string {
  const d = toValidDateInstance(dateVal);
  if (!d) return 'N/A';
  try {
    return d.toLocaleTimeString(locales, { timeZone: APP_TIMEZONE, ...options });
  } catch {
    const p = getISTDateParts(d);
    const ampm = p.hours >= 12 ? 'PM' : 'AM';
    const h = p.hours % 12 || 12;
    return `${String(h).padStart(2, '0')}:${String(p.minutes).padStart(2, '0')} ${ampm}`;
  }
}

/**
 * Formats a full date + time string in IST using Intl locale formatting.
 */
export function formatISTDateTime(
  dateVal: any,
  options?: Intl.DateTimeFormatOptions,
  locales: string = 'en-IN'
): string {
  const d = toValidDateInstance(dateVal);
  if (!d) return 'N/A';
  try {
    return d.toLocaleString(locales, { timeZone: APP_TIMEZONE, ...options });
  } catch {
    return formatISTDateTime12h(d);
  }
}

/**
 * Formats DD-MM-YYYY hh:mm AM/PM in IST.
 */
export function formatISTDateTime12h(dateVal: any): string {
  const d = toValidDateInstance(dateVal);
  if (!d) return 'N/A';
  const { day, month, year, hours: rawHours, minutes } = getISTDateParts(d);
  const ampm = rawHours >= 12 ? 'PM' : 'AM';
  const h = rawHours % 12 || 12;
  return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year} ${String(h).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${ampm}`;
}
