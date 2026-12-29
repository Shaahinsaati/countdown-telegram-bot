// tasks/reminders.js — runs every minute (see tgcloud.jsonc schedules).
// Port of bot.py's send_due_reminders: day milestones 30/14/7/3/1/0 from
// 09:00 Asia/Tehran, plus 1h-before and at-time for timed items, deduped
// through reminders_sent (INSERT OR IGNORE claim before sending).
import { db } from 'sdk';
import { countdowns } from '../schema.js';
import { tehranNow } from '../lib/dates.js';
import { describe } from '../lib/i18n.js';
import { dueReminders, REMINDER_TITLES } from '../lib/logic.js';
import { getPrefs, guiKeyboard, sendText, claimReminder } from '../lib/store.js';

export default async function () {
  const now = tehranNow();
  const rows = await db.select().from(countdowns).all();
  for (const row of rows) {
    for (const due of dueReminders(row, now)) {
      const claimed = await claimReminder(row.id, due.occurrence, due.milestone);
      if (!claimed) continue;
      const { lang, calendar } = await getPrefs(row.chatId);
      const title = REMINDER_TITLES[due.kind][lang] || REMINDER_TITLES[due.kind].en;
      await sendText(
        row.chatId,
        title + describe(row, now.date, lang, calendar),
        guiKeyboard(lang, calendar),
      );
    }
  }
}
