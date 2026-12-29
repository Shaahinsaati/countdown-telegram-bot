// Pure logic ported from bot.py: deep-link decoding, Mini App op
// validation/normalization, and reminder-due computation. No 'sdk' imports.
import {
  parseDate, parseMonthDay, parseTime, occurrence, diffDays,
  tehranEpochMs, REMINDER_DAYS, REMINDER_HOUR, field,
} from './dates.js';

export const DEEP_LINK_CATEGORIES = {
  E: 'Exam', B: 'Birthday', H: 'Holiday', C: 'Concert', T: 'Trip', O: 'Other',
};

function b64urlDecodeToText(payload) {
  const b64 = payload.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - (payload.length % 4)) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * Decode a Mini App deep-link payload (/start <payload>), base64url of:
 *   Add:    A<e|b><YYYYMMDD><HHMM or ----><category code><6 hex color>
 *           <e|f lang><g|j calendar><jalali MMDD or 0000><title>
 *           (older payloads without the HHMM block still decode)
 *   Delete: D<id><e|f lang><g|j calendar>
 * Returns an op payload object or null.
 */
export function decodeDeepLink(payload) {
  let text;
  try {
    text = b64urlDecodeToText(String(payload));
  } catch {
    return null;
  }
  if (text.startsWith('D') && text.length >= 4) {
    const lang = text[text.length - 2] === 'f' ? 'fa' : 'en';
    const calendar = text[text.length - 1] === 'j' ? 'jalali' : 'gregorian';
    const idPart = text.slice(1, -2);
    if (/^\d+$/.test(idPart)) {
      return { action: 'delete', id: Number(idPart), lang, calendar };
    }
    return null;
  }
  if (text.startsWith('A') && text.length > 23) {
    const kind = text[1] === 'b' ? 'birthday' : 'event';
    const date = `${text.slice(2, 6)}-${text.slice(6, 8)}-${text.slice(8, 10)}`;
    let offset = 0, eventTime = null;
    if (/\d/.test(text[10]) || text[10] === '-') { // HHMM or ---- block
      offset = 4;
      if (/^\d{4}$/.test(text.slice(10, 14))) {
        eventTime = parseTime(`${text.slice(10, 12)}:${text.slice(12, 14)}`);
      }
    }
    const category = DEEP_LINK_CATEGORIES[text[10 + offset]] || 'Other';
    const color = '#' + text.slice(11 + offset, 17 + offset);
    const lang = text[17 + offset] === 'f' ? 'fa' : 'en';
    const calendar = text[18 + offset] === 'j' ? 'jalali' : 'gregorian';
    const jalaliMonth = Number(text.slice(19 + offset, 21 + offset));
    const jalaliDay = Number(text.slice(21 + offset, 23 + offset));
    const title = text.slice(23 + offset).trim();
    if (!title) return null;
    const result = {
      action: 'add', kind, title, date, category, color,
      time: eventTime, lang, calendar,
    };
    if (jalaliMonth) {
      result.jalali_month = jalaliMonth;
      result.jalali_day = jalaliDay;
    }
    return result;
  }
  return null;
}

const clip = (v, n) => String(v ?? '').trim().slice(0, n);

/**
 * Validate + normalize an add/edit payload into countdown column values
 * (camelCase, matching schema.js). Returns { values } or { error } where
 * error is the exact user-facing message bot.py produced.
 */
export function normalizeCountdownFields(payload) {
  const title = clip(payload.title, 120);
  if (!title) return { error: '⚠️ Give your countdown a name first.' };
  const category = clip(payload.category, 40) || null;
  const color = clip(payload.color, 40) || null;
  const eventTime = parseTime(payload.time);
  try {
    if (payload.kind === 'birthday' && payload.jalali_month) {
      const month = Number(payload.jalali_month);
      const day = Number(payload.jalali_day);
      if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) {
        throw new Error('Use a valid Shamsi date');
      }
      return { values: {
        kind: 'birthday', title, month, day, eventDate: null,
        category, color, calendar: 'jalali', eventTime,
      } };
    }
    if (payload.kind === 'birthday') {
      const [month, day] = parseMonthDay(String(payload.date ?? ''));
      return { values: {
        kind: 'birthday', title, month, day, eventDate: null,
        category, color, calendar: null, eventTime,
      } };
    }
    const when = parseDate(String(payload.date ?? ''));
    return { values: {
      kind: 'event', title, eventDate: when, month: null, day: null,
      category, color, calendar: null, eventTime,
    } };
  } catch (e) {
    return { error: `⚠️ ${e.message}` };
  }
}

/**
 * Which reminder milestones are due for one row right now — a direct port
 * of send_due_reminders' conditions. `now` is tehranNow() output
 * ({ date, hour, epochMs }). Returns [{ milestone, occurrence, kind }]
 * where milestone is days_before (30/14/7/3/1/0, or -60 = 1h before,
 * -100 = at time) and kind is 'day' | 'hour' | 'attime'.
 * Dedupe (reminders_sent) is the caller's job.
 */
export function dueReminders(row, now) {
  const on = now.date;
  const when = occurrence(row, on);
  const due = [];
  const eventTime = field(row, 'eventTime', 'event_time');
  if (eventTime && when === on) {
    const eventMs = tehranEpochMs(on, eventTime);
    const windows = [
      { milestone: -60, kind: 'hour', start: eventMs - 3600000, end: eventMs },
      { milestone: -100, kind: 'attime', start: eventMs, end: eventMs + 7200000 },
    ];
    for (const w of windows) {
      if (w.start <= now.epochMs && now.epochMs < w.end) {
        due.push({ milestone: w.milestone, occurrence: when, kind: w.kind });
      }
    }
  }
  if (now.hour >= REMINDER_HOUR) {
    const days = diffDays(when, on);
    if (REMINDER_DAYS.includes(days)) {
      due.push({ milestone: days, occurrence: when, kind: 'day' });
    }
  }
  return due;
}

export const REMINDER_TITLES = {
  day: { fa: '\u200F🔔 یادآوری\n', en: '🔔 Reminder\n' },
  hour: { fa: '\u200F⏰ یک ساعت دیگر\n', en: '⏰ In 1 hour\n' },
  attime: { fa: '\u200F⏰ الان وقتشه!\n', en: "⏰ It's time!\n" },
};
