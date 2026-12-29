// handlers/message.js — every bot command, ported from bot.py's handle().
// Deep-link /start payloads and web_app_data (Save & close fallback) included.
import { db } from 'sdk';
import { eq, and } from 'sdk/db';
import { countdowns } from '../schema.js';
import {
  parseDate, parseMonthDay, splitTimePrefix, jalaliToGregorian,
  occurrence, todayTehran, fromISO,
} from '../lib/dates.js';
import { HELP, HELP_FA, describe } from '../lib/i18n.js';
import { decodeDeepLink } from '../lib/logic.js';
import { getPrefs, setPrefs, listRows, guiKeyboard, sendText, applyOp }
  from '../lib/store.js';

const MARKUP_COMMANDS = ['/start', '/help', '/app', '/list'];

async function handleCommand(chatId, text) {
  const trimmed = text.trim();
  const parts = trimmed.split(/\s+/);
  // bot.py: split(maxsplit=2) — cmd, arg1, rest-of-line
  const rest = trimmed.slice(parts[0].length).trim();
  const arg1 = parts[1] || '';
  const afterArg1 = rest.slice(arg1.length).trim();
  const { lang, calendar } = await getPrefs(chatId);
  const fa = lang === 'fa';
  const helpText = fa ? HELP_FA : HELP;
  if (!trimmed) return helpText;
  const cmd = parts[0].split('@')[0].toLowerCase();
  const on = todayTehran();

  if (cmd === '/start' || cmd === '/help') {
    if (cmd === '/start' && arg1) {
      const payload = decodeDeepLink(arg1);
      if (payload) return (await applyOp(chatId, payload)).message;
    }
    return helpText;
  }

  if (cmd === '/language') {
    const choice = arg1.toLowerCase();
    if (['fa', 'فارسی', 'persian'].includes(choice)) {
      await setPrefs(chatId, 'fa', null);
      return 'زبان فارسی شد 🇮🇷\n\n' + HELP_FA;
    }
    if (['en', 'english'].includes(choice)) {
      await setPrefs(chatId, 'en', null);
      return 'Language set to English 🇬🇧\n\n' + HELP;
    }
    return 'Usage: /language fa  or  /language en\nاستفاده: /language fa یا /language en';
  }

  if (cmd === '/calendar') {
    const choice = arg1.toLowerCase();
    if (['shamsi', 'jalali', 'شمسی', 'جلالی'].includes(choice)) {
      await setPrefs(chatId, null, 'jalali');
      return fa
        ? 'تقویم شمسی شد ☀️ تاریخ‌ها را می‌توانید شمسی وارد کنید، مثلاً:\n/add 1405-10-15 امتحان ریاضی'
        : 'Calendar set to Shamsi ☀️ You can enter Shamsi dates now, e.g.:\n/add 1405-10-15 Math exam';
    }
    if (['gregorian', 'میلادی'].includes(choice)) {
      await setPrefs(chatId, null, 'gregorian');
      return fa ? 'تقویم میلادی شد.' : 'Calendar set to Gregorian.';
    }
    return 'Usage: /calendar shamsi  or  /calendar gregorian';
  }

  if (cmd === '/app') {
    return fa
      ? 'دکمه «⏳ باز کردن شمارش‌ها» را بزنید 👇'
      : 'Tap “⏳ Open Countdowns” below to open the app 👇';
  }

  if (cmd === '/add') {
    if (!arg1 || !afterArg1) {
      return fa ? 'استفاده: /add 1405-10-15 امتحان ریاضی' : 'Usage: /add 2027-01-15 Math exam';
    }
    let when;
    try {
      when = parseDate(arg1);
      const p = fromISO(when);
      if (p.y < 1700) when = jalaliToGregorian(p.y, p.m, p.d); // Shamsi date
    } catch (e) {
      return `⚠️ ${e.message}`;
    }
    const [eventTime, title] = splitTimePrefix(afterArg1);
    const res = await db.insert(countdowns).values({
      chatId, kind: 'event', title, eventDate: when, eventTime,
    }).run();
    const row = await db.select().from(countdowns)
      .where(eq(countdowns.id, res.lastInsertRowid)).get();
    return (fa ? '\u200F✅ اضافه شد\n' : 'Added ✅\n') + describe(row, on, lang, calendar);
  }

  if (cmd === '/birthday') {
    if (!arg1 || !afterArg1) {
      return fa ? 'استفاده: /birthday 01-01 سارا' : 'Usage: /birthday 03-14 Sara';
    }
    let month, day;
    try {
      [month, day] = parseMonthDay(arg1);
    } catch (e) {
      return `⚠️ ${e.message}`;
    }
    // With the Shamsi calendar selected, the month/day are Shamsi.
    const cal = calendar === 'jalali' ? 'jalali' : null;
    const [eventTime, title] = splitTimePrefix(afterArg1);
    const res = await db.insert(countdowns).values({
      chatId, kind: 'birthday', title, month, day, calendar: cal, eventTime,
    }).run();
    const row = await db.select().from(countdowns)
      .where(eq(countdowns.id, res.lastInsertRowid)).get();
    return (fa ? '\u200F✅ اضافه شد\n' : 'Added ✅\n') + describe(row, on, lang, calendar);
  }

  if (cmd === '/list' || cmd === '/next') {
    const rows = await listRows(chatId);
    if (!rows.length) {
      return fa ? 'هنوز شمارشی ندارید.\n\n' + HELP_FA : 'No countdowns yet.\n\n' + HELP;
    }
    rows.sort((a, b) => occurrence(a, on).localeCompare(occurrence(b, on)));
    if (cmd === '/next') {
      const upcoming = rows.filter((r) => occurrence(r, on) >= on);
      if (!upcoming.length) {
        return fa ? 'رویداد پیش‌رویی نیست.'
          : 'Nothing upcoming. Add one with /add or /birthday.';
      }
      return (fa ? 'نزدیک‌ترین:\n' : 'Next up:\n')
        + describe(upcoming[0], on, lang, calendar);
    }
    return rows.map((r) => describe(r, on, lang, calendar)).join('\n\n');
  }

  if (cmd === '/delete') {
    const idText = arg1.replace(/^#/, '');
    if (!/^\d+$/.test(idText)) return 'Usage: /delete 3  (ids are shown in /list)';
    const res = await db.delete(countdowns).where(and(
      eq(countdowns.id, Number(idText)), eq(countdowns.chatId, chatId))).run();
    if (res.rowsAffected) return fa ? '\u200F🗑️ حذف شد' : 'Deleted 🗑️';
    return fa ? 'شمارشی با این شماره نیست.' : 'No countdown with that id in this chat.';
  }

  return fa ? 'این دستور را نمی‌شناسم.\n\n' + HELP_FA
    : "I don't know that one yet.\n\n" + HELP;
}

export default async function (message) {
  const chatId = message.chat && message.chat.id;
  if (!chatId) return;
  if (message.web_app_data && message.web_app_data.data) {
    let payload = null;
    try { payload = JSON.parse(message.web_app_data.data); } catch { /* below */ }
    const { message: reply } = payload
      ? await applyOp(chatId, payload)
      : { message: "⚠️ I couldn't read that from the app. Please try again." };
    const { lang, calendar } = await getPrefs(chatId);
    await sendText(chatId, reply, guiKeyboard(lang, calendar));
    return;
  }
  if (message.text) {
    const reply = await handleCommand(chatId, message.text);
    const cmd = message.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
    let markup;
    if (MARKUP_COMMANDS.includes(cmd)) {
      const { lang, calendar } = await getPrefs(chatId);
      markup = guiKeyboard(lang, calendar);
    }
    await sendText(chatId, reply, markup);
  }
}
