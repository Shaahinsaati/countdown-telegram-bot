// Pure date logic ported from bot.py. No 'sdk' imports: this module is
// unit-tested locally with plain node. Dates are ISO strings ('YYYY-MM-DD')
// or {y, m, d} parts; arithmetic goes through UTC to avoid TZ drift.

export const REMINDER_DAYS = [30, 14, 7, 3, 1, 0];
export const REMINDER_HOUR = 9; // Asia/Tehran
// Iran abolished DST in 2022; Tehran is fixed at UTC+03:30.
export const TEHRAN_OFFSET_MIN = 210;

const pad = (n) => String(n).padStart(2, '0');
export const toISO = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

export function fromISO(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
}

function isRealDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function addDays(iso, n) {
  const p = fromISO(iso);
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return toISO({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
}

export function diffDays(aIso, bIso) {
  const a = fromISO(aIso), b = fromISO(bIso);
  return Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 86400000);
}

// Weekday with Monday=0 .. Sunday=6, like Python's date.weekday().
export function weekdayMon0(iso) {
  const p = fromISO(iso);
  return (new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay() + 6) % 7;
}

/** Current wall-clock parts in Asia/Tehran for an epoch-ms instant. */
export function tehranNow(epochMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(epochMs));
  const get = (t) => +parts.find((p) => p.type === t).value;
  return {
    date: toISO({ y: get('year'), m: get('month'), d: get('day') }),
    hour: get('hour'), minute: get('minute'), second: get('second'),
    epochMs,
  };
}

export const todayTehran = (epochMs = Date.now()) => tehranNow(epochMs).date;

/** Epoch ms of a Tehran wall-clock date + 'HH:MM'. */
export function tehranEpochMs(iso, hhmm) {
  const p = fromISO(iso);
  const [h, min] = hhmm.split(':').map(Number);
  return Date.UTC(p.y, p.m - 1, p.d, h, min) - TEHRAN_OFFSET_MIN * 60000;
}

// ---------- parsing (bot.py: parse_date / parse_time / ...) ----------

/** Accept YYYY-MM-DD or YYYY/MM/DD. Returns ISO string; throws Error. */
export function parseDate(text) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(text || '').trim());
  if (!m) throw new Error('Use a date like 2027-01-15');
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  // Shamsi years (<1700) are converted by the caller, like bot.py; only
  // validate Gregorian-shaped years here so 1405-12-30 isn't rejected early.
  if (y >= 1700 && !isRealDate(y, mo, d)) throw new Error('Use a date like 2027-01-15');
  if (mo < 1 || mo > 12 || d < 1 || d > 31) throw new Error('Use a date like 2027-01-15');
  return toISO({ y, m: mo, d });
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const toLatinDigits = (s) =>
  String(s).replace(/[۰-۹]/g, (c) => String(FA_DIGITS.indexOf(c)));
export const faNum = (v) => String(v).replace(/[0-9]/g, (c) => FA_DIGITS[+c]);

/** Accept HH:MM (24h, Persian digits ok); return 'HH:MM' or null. */
export function parseTime(text) {
  if (!text) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(toLatinDigits(String(text).trim()));
  if (!m) return null;
  const [h, min] = [+m[1], +m[2]];
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** '<date> 11:30 title' rest -> ['11:30', 'title']. */
export function splitTimePrefix(rest) {
  const m = /^([0-9۰-۹]{1,2}:[0-9۰-۹]{2})\s+([\s\S]*)$/.exec(String(rest || '').trim());
  if (m && parseTime(m[1])) return [parseTime(m[1]), m[2].trim()];
  return [null, String(rest || '').trim()];
}

/** Accept MM-DD, MM/DD, or YYYY-MM-DD (year ignored). Returns [month, day]. */
export function parseMonthDay(text) {
  const t = String(text || '').trim();
  let m = /^\d{4}[-/](\d{1,2})[-/](\d{1,2})$/.exec(t) || /^(\d{1,2})[-/](\d{1,2})$/.exec(t);
  if (!m) throw new Error('Use a date like 03-14');
  const [month, day] = [+m[1], +m[2]];
  if (!isRealDate(2000, month, day)) throw new Error('Use a date like 03-14'); // incl. Feb 29
  return [month, day];
}

// ---------- Jalali (Shamsi) calendar ----------
// Same jalaali algorithm as bot.py (33-year cycles with break points).

const JALALI_BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
  1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
export const JALALI_MONTHS_FA = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const WEEKDAYS_FA = ['دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه', 'یکشنبه'];

const div = (a, b) => Math.trunc(a / b);
const mod = (a, b) => a - div(a, b) * b;

function jalCal(jy) {
  const gy = jy + 621;
  let leapJ = -14, jp = JALALI_BREAKS[0], jump = 0;
  for (const jm of JALALI_BREAKS.slice(1)) {
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
    + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { y: gy, m: gm, d: gd };
}

/** Jalali y/m/d -> Gregorian ISO string. */
export function jalaliToGregorian(jy, jm, jd) {
  const { gy, march } = jalCal(jy);
  const jdn = g2d(gy, 3, march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  return toISO(d2g(jdn));
}

/** Gregorian ISO string -> [jy, jm, jd]. */
export function gregorianToJalali(iso) {
  const p = fromISO(iso);
  const jdn = g2d(p.y, p.m, p.d);
  let jy = p.y - 621;
  const { leap, gy, march } = jalCal(jy);
  let k = jdn - g2d(gy, 3, march);
  if (k >= 0) {
    if (k <= 185) return [jy, 1 + div(k, 31), mod(k, 31) + 1];
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (leap === 1) k += 1;
  }
  return [jy, 7 + div(k, 30), mod(k, 30) + 1];
}

const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDate(iso, lang = 'en', calendar = 'gregorian') {
  const p = fromISO(iso);
  const wd = weekdayMon0(iso);
  if (calendar === 'jalali') {
    const [jy, jm, jd] = gregorianToJalali(iso);
    if (lang === 'fa') return faNum(`${WEEKDAYS_FA[wd]} ${jd} ${JALALI_MONTHS_FA[jm - 1]} ${jy}`);
    return `${WEEKDAYS_EN[wd]} ${jd} ${JALALI_MONTHS_FA[jm - 1]} ${jy}`;
  }
  if (lang === 'fa') return faNum(`${WEEKDAYS_FA[wd]} ${p.d}/${p.m}/${p.y}`);
  return `${WEEKDAYS_EN[wd]} ${pad(p.d)} ${MONTHS_EN[p.m - 1]} ${p.y}`;
}

// ---------- occurrences ----------

/** Next month/day on or after `on` (Feb 29 -> Feb 28 off-years). ISO out. */
export function nextBirthday(month, day, onIso) {
  const on = fromISO(onIso);
  for (const year of [on.y, on.y + 1]) {
    const cand = isRealDate(year, month, day)
      ? toISO({ y: year, m: month, d: day })
      : toISO({ y: year, m: month, d: 28 });
    if (cand >= onIso) return cand;
  }
  throw new Error('unreachable');
}

/** Next Jalali month/day on or after `on` (Esfand 30 -> 29 off-years). */
export function nextJalaliBirthday(month, day, onIso) {
  const [jy] = gregorianToJalali(onIso);
  for (const year of [jy, jy + 1]) {
    let d = day, cand;
    for (;;) {
      cand = jalaliToGregorian(year, month, d);
      const back = gregorianToJalali(cand);
      if (back[0] === year && back[1] === month && back[2] === d) break;
      d -= 1;
    }
    if (cand >= onIso) return cand;
  }
  throw new Error('unreachable');
}

// Row field access tolerant of camelCase (db builder) and snake_case (raw).
export const field = (row, camel, snake) => row[camel] ?? row[snake] ?? null;

/** Occurrence ISO date of a countdown row relative to `onIso`. */
export function occurrence(row, onIso) {
  if (row.kind === 'birthday') {
    return row.calendar === 'jalali'
      ? nextJalaliBirthday(row.month, row.day, onIso)
      : nextBirthday(row.month, row.day, onIso);
  }
  return field(row, 'eventDate', 'event_date');
}
