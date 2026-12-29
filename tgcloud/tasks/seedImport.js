// tasks/seedImport.js — one-time data import from the old SQLite DB.
// Run after deploy+migrate, e.g.:
//   npx tgcloud run tasks/seedImport '{"prefs":[{"chat_id":123456789,"lang":"fa","calendar":"jalali"}],"countdowns":[]}'
// Rows use the old snake_case column names; inserts are INSERT OR IGNORE
// so re-running is harmless. Explicit ids are preserved.
import { db } from 'sdk';
import { sql } from 'sdk/db';

export default async function (input) {
  const prefs = Array.isArray(input.prefs) ? input.prefs : [];
  const items = Array.isArray(input.countdowns) ? input.countdowns : [];
  const sent = Array.isArray(input.reminders_sent) ? input.reminders_sent : [];
  let nPrefs = 0, nItems = 0, nSent = 0;
  for (const p of prefs) {
    const res = await db.run(sql`
      INSERT OR IGNORE INTO chat_prefs (chat_id, lang, calendar)
      VALUES (${p.chat_id}, ${p.lang || 'fa'}, ${p.calendar || 'jalali'})`);
    nPrefs += res.rowsAffected;
  }
  for (const r of items) {
    const res = await db.run(sql`
      INSERT OR IGNORE INTO countdowns
        (id, chat_id, kind, title, event_date, month, day, created_at,
         category, color, calendar, event_time)
      VALUES (${r.id ?? null}, ${r.chat_id}, ${r.kind}, ${r.title},
        ${r.event_date ?? null}, ${r.month ?? null}, ${r.day ?? null},
        ${r.created_at || '1970-01-01 00:00:00'}, ${r.category ?? null},
        ${r.color ?? null}, ${r.calendar ?? null}, ${r.event_time ?? null})`);
    nItems += res.rowsAffected;
  }
  for (const r of sent) {
    const res = await db.run(sql`
      INSERT OR IGNORE INTO reminders_sent (countdown_id, occurrence_date, days_before)
      VALUES (${r.countdown_id}, ${r.occurrence_date}, ${r.days_before})`);
    nSent += res.rowsAffected;
  }
  console.log(`seedImport: prefs +${nPrefs}, countdowns +${nItems}, reminders_sent +${nSent}`);
}
