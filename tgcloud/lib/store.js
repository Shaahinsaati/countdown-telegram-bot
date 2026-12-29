// DB + Bot API layer shared by the handler, endpoints and tasks.
// Port of bot.py's storage, handle_web_app_data and gui_keyboard.
import { db, api } from 'sdk';
import { eq, and, or, isNull, desc, sql } from 'sdk/db';
import { countdowns, chatPrefs } from '../schema.js';
import { MINI_APP_URL } from './config.js';
import { todayTehran } from './dates.js';
import { describe } from './i18n.js';
import { normalizeCountdownFields } from './logic.js';

export async function getPrefs(chatId) {
  const row = await db.select().from(chatPrefs)
    .where(eq(chatPrefs.chatId, chatId)).get();
  if (row) return { lang: row.lang, calendar: row.calendar };
  return { lang: 'fa', calendar: 'jalali' }; // new-user defaults
}

export async function setPrefs(chatId, lang, calendar) {
  const cur = await getPrefs(chatId);
  const next = {
    lang: ['en', 'fa'].includes(lang) ? lang : cur.lang,
    calendar: ['gregorian', 'jalali'].includes(calendar) ? calendar : cur.calendar,
  };
  await db.insert(chatPrefs).values({ chatId, ...next })
    .onConflictDoUpdate({
      target: chatPrefs.chatId,
      set: { lang: next.lang, calendar: next.calendar },
    }).run();
  return next;
}

export async function listRows(chatId) {
  return db.select().from(countdowns)
    .where(eq(countdowns.chatId, chatId)).all();
}

/** Shape the Mini App consumes (same fields its card renderer expects). */
export function toClientItem(row) {
  return {
    id: row.id, kind: row.kind, title: row.title,
    date: row.eventDate ?? null, month: row.month ?? null, day: row.day ?? null,
    category: row.category ?? null, color: row.color ?? null,
    calendar: row.calendar ?? null, time: row.eventTime ?? null,
  };
}

export async function clientList(chatId) {
  const rows = await listRows(chatId);
  return rows.map(toClientItem);
}

/** Inline button opening the Mini App. Inline launches carry initData
 *  (reply-keyboard launches do not), which the endpoints need. The list
 *  itself now loads via the `list` endpoint; lang/cal ride along so the
 *  first paint is already in the user's language/calendar. */
export function guiKeyboard(lang, calendar) {
  const sep = MINI_APP_URL.includes('?') ? '&' : '?';
  const button = lang === 'fa' ? '⏳ باز کردن شمارش‌ها' : '⏳ Open Countdowns';
  return {
    inline_keyboard: [[{
      text: button,
      web_app: { url: `${MINI_APP_URL}${sep}lang=${lang}&cal=${calendar}` },
    }]],
  };
}

export async function sendText(chatId, text, replyMarkup) {
  try {
    await api.sendMessage({
      chat_id: chatId, text,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (e) {
    console.error('sendMessage failed:', e.description || e.message || e);
  }
}

async function findByTitleFallback(chatId, title, date) {
  return db.select().from(countdowns).where(and(
    eq(countdowns.chatId, chatId),
    eq(countdowns.title, title),
    or(eq(countdowns.eventDate, date ?? null), isNull(countdowns.eventDate)),
  )).orderBy(desc(countdowns.id)).get();
}

/**
 * Apply one Mini App op (add/edit/delete/batch) for a chat.
 * Returns { ok, message } with bot.py's exact reply text.
 */
export async function applyOp(chatId, payload) {
  const on = todayTehran();
  if (!payload || typeof payload !== 'object') {
    return { ok: false, message: "⚠️ I couldn't read that from the app. Please try again." };
  }
  if (payload.action === 'batch') {
    const results = [];
    for (const item of (payload.items || []).slice(0, 50)) {
      if (item && ['add', 'delete', 'edit'].includes(item.action)) {
        results.push((await applyOp(chatId, item)).message);
      }
    }
    return { ok: results.length > 0, message: results.join('\n\n') || '⚠️ Nothing to save.' };
  }
  const { lang, calendar } = await setPrefs(chatId, payload.lang, payload.calendar);
  const fa = lang === 'fa';

  if (payload.action === 'add' || payload.action === 'edit') {
    const { values, error } = normalizeCountdownFields(payload);
    if (error) return { ok: false, message: error };
    if (payload.action === 'add') {
      const res = await db.insert(countdowns).values({ chatId, ...values }).run();
      const row = await db.select().from(countdowns)
        .where(eq(countdowns.id, res.lastInsertRowid)).get();
      return { ok: true, message: (fa ? '\u200F✅ اضافه شد\n' : 'Added ✅\n')
        + describe(row, on, lang, calendar) };
    }
    // edit: by id first, then old_title/old_date fallback (just-added items
    // may not have a server id on the client yet).
    let target = null;
    const id = Number(payload.id);
    if (Number.isInteger(id)) {
      target = await db.select().from(countdowns).where(and(
        eq(countdowns.id, id), eq(countdowns.chatId, chatId))).get();
    }
    if (!target && payload.old_title) {
      target = await findByTitleFallback(
        chatId, String(payload.old_title).slice(0, 120), payload.old_date);
    }
    if (!target) {
      return { ok: false, message: fa ? 'این شمارش پیدا نشد.' : "That countdown wasn't found." };
    }
    await db.update(countdowns).set(values)
      .where(eq(countdowns.id, target.id)).run();
    const row = await db.select().from(countdowns)
      .where(eq(countdowns.id, target.id)).get();
    return { ok: true, message: (fa ? '\u200F✅ ویرایش شد\n' : 'Edited ✅\n')
      + describe(row, on, lang, calendar) };
  }

  if (payload.action === 'delete') {
    const id = Number(payload.id);
    let deleted = 0;
    if (Number.isInteger(id)) {
      const res = await db.delete(countdowns).where(and(
        eq(countdowns.id, id), eq(countdowns.chatId, chatId))).run();
      deleted = res.rowsAffected;
    }
    if (!deleted && payload.title) {
      const target = await findByTitleFallback(
        chatId, String(payload.title).slice(0, 120), payload.date);
      if (target) {
        const res = await db.delete(countdowns)
          .where(eq(countdowns.id, target.id)).run();
        deleted = res.rowsAffected;
      }
    }
    if (deleted) return { ok: true, message: fa ? '\u200F🗑️ حذف شد' : 'Deleted 🗑️' };
    return { ok: false, message: fa
      ? 'این شمارش قبلاً حذف شده است.' : 'That countdown is already gone.' };
  }

  return { ok: false, message: '⚠️ Unknown action from the app.' };
}

/** Insert-or-ignore a reminders_sent row; true if this call claimed it. */
export async function claimReminder(countdownId, occurrenceDate, daysBefore) {
  const res = await db.run(sql`
    INSERT OR IGNORE INTO reminders_sent (countdown_id, occurrence_date, days_before)
    VALUES (${countdownId}, ${occurrenceDate}, ${daysBefore})`);
  return res.rowsAffected > 0;
}
