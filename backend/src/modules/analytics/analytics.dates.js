// All dates here are plain 'YYYY-MM-DD' strings on the India calendar. No time zone maths on
// dates: the calendar day is computed once (businessDateOf) and then only added to or compared.
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 330 * 60_000;

export function isYmd(value) {
  if (typeof value !== 'string') return false;
  const match = YMD.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const utcMs = (ymd) => {
  const [year, month, day] = ymd.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};
const ymdOf = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (ymd, count) => ymdOf(utcMs(ymd) + count * DAY_MS);
export const diffDays = (from, to) => Math.round((utcMs(to) - utcMs(from)) / DAY_MS);
export const countDays = (from, to) => diffDays(from, to) + 1;

export function eachDay(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

// Monday-based weeks.
export function weekStart(ymd) {
  const weekday = (new Date(utcMs(ymd)).getUTCDay() + 6) % 7;
  return addDays(ymd, -weekday);
}
export const monthStart = (ymd) => `${ymd.slice(0, 8)}01`;

export function bucketStart(ymd, group) {
  if (group === 'week') return weekStart(ymd);
  if (group === 'month') return monthStart(ymd);
  return ymd;
}

// Hour of day (0-23) in India time for a Date or ISO string; null when it is not a valid time.
export function istHour(value) {
  if (value === null || value === undefined) return null;
  const ms = (value instanceof Date ? value : new Date(value)).getTime();
  if (!Number.isFinite(ms)) return null;
  return new Date(ms + IST_OFFSET_MS).getUTCHours();
}

// Split [from, to] into consecutive ranges of at most `size` days.
export function chunkRange(from, to, size) {
  const chunks = [];
  let start = from;
  while (start <= to) {
    const limit = addDays(start, size - 1);
    const end = limit < to ? limit : to;
    chunks.push({ from: start, to: end });
    start = addDays(end, 1);
  }
  return chunks;
}
