// User-facing strings + describe(), ported verbatim from bot.py. Pure.
import { occurrence, formatDate, diffDays, faNum, field } from './dates.js';

export const HELP = `⏳ Countdown

Tap the "Open Countdowns" button below for the graphical app, or use commands:
/app — open the graphical countdown app
/add 2027-01-15 11:30 Math exam — countdown to a date (time optional)
/birthday 03-14 Sara — a birthday that repeats every year
/list — all your countdowns, soonest first
/next — just the next one coming up
/delete 3 — remove countdown #3 (ids are shown in /list)

I'll also remind you automatically 30, 14, 7, 3, 1 and 0 days before.
Language: /language fa or /language en · Calendar: /calendar shamsi or /calendar gregorian`;

export const HELP_FA = `⏳ شمارش معکوس

برای باز کردن برنامه گرافیکی، دکمه «⏳ باز کردن شمارش‌ها» را بزنید، یا از دستورها استفاده کنید:
/app — باز کردن برنامه گرافیکی
/add 1405-10-15 11:30 امتحان ریاضی — شمارش معکوس تا یک تاریخ (ساعت اختیاری است)
/birthday 03-14 سارا — تولدی که هر سال تکرار می‌شود
/list — همه شمارش‌های شما
/next — نزدیک‌ترین شمارش
/delete 3 — حذف شمارش شماره ۳

۳۰، ۱۴، ۷، ۳، ۱ و ۰ روز قبل از هر رویداد هم خودکار یادآوری می‌کنم.
زبان: /language fa یا /language en · تقویم: /calendar shamsi یا /calendar gregorian`;

export function describe(row, onIso, lang = 'en', calendar = 'gregorian') {
  const when = occurrence(row, onIso);
  const days = diffDays(when, onIso);
  const eventTime = field(row, 'eventTime', 'event_time');
  const icon = row.kind === 'birthday' ? '🎂' : '⏳';
  let title = row.title;
  // One fact per line, each Persian line prefixed with a right-to-left mark.
  // A single mixed line (id, emoji, title, date, time, parentheses) gets its
  // segments shuffled by bidi rendering in Telegram clients.
  const RLM = '\u200F';
  if (lang === 'fa') {
    if (row.kind === 'birthday') title = `تولد ${title}`;
    let left;
    if (days === 0) left = '🎉 امروز!';
    else if (days === 1) left = '⏳ فردا';
    else if (days > 1) left = `⏳ ${faNum(days)} روز دیگر`;
    else if (days === -1) left = '⏳ دیروز';
    else left = `⏳ ${faNum(-days)} روز پیش`;
    const at = eventTime ? `، ساعت ${faNum(eventTime)}` : '';
    return [
      `${RLM}${icon} ${title} — شمارهٔ ${faNum(row.id)}`,
      `${RLM}📅 ${formatDate(when, lang, calendar)}${at}`,
      `${RLM}${left}`,
    ].join('\n');
  }
  if (row.kind === 'birthday') title = `${title}'s birthday`;
  let left;
  if (days === 0) left = '🎉 today!';
  else if (days === 1) left = '⏳ tomorrow';
  else if (days > 1) left = `⏳ in ${days} days`;
  else if (days === -1) left = '⏳ yesterday';
  else left = `⏳ ${-days} days ago`;
  const at = eventTime ? ` at ${eventTime}` : '';
  return [
    `${icon} ${title} (#${row.id})`,
    `📅 ${formatDate(when, lang, calendar)}${at}`,
    left,
  ].join('\n');
}
