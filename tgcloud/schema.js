import { table, integer, text, index, check, primaryKey, sql } from 'sdk/db';

// Mirrors the old SQLite schema (countdowns.db). No foreign keys: the
// platform runs with FKs off, so integrity is enforced in app code.

export const countdowns = table('countdowns', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  chatId: integer('chat_id').notNull(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  eventDate: text('event_date'),
  month: integer('month'),
  day: integer('day'),
  createdAt: text('created_at').notNull().default(sql`(CURRENT_TIMESTAMP)`),
  category: text('category'),
  color: text('color'),
  calendar: text('calendar'),
  eventTime: text('event_time'),
}, (t) => ({
  chatIdx: index('idx_countdowns_chat').on(t.chatId),
  eventDateIdx: index('idx_countdowns_event_date').on(t.eventDate),
  kindCheck: check('countdowns_kind_check', sql`${t.kind} in ('event', 'birthday')`),
}));

export const chatPrefs = table('chat_prefs', {
  chatId: integer('chat_id').primaryKey(),
  lang: text('lang').notNull().default('fa'),
  calendar: text('calendar').notNull().default('jalali'),
});

export const remindersSent = table('reminders_sent', {
  countdownId: integer('countdown_id').notNull(),
  occurrenceDate: text('occurrence_date').notNull(),
  daysBefore: integer('days_before').notNull(),
}, (t) => ({
  pk: primaryKey({ columns: [t.countdownId, t.occurrenceDate, t.daysBefore] }),
}));
