<div align="center">

# ⏳ Countdown — Telegram bot & Mini App

**A Hurry-style countdown bot that lives entirely on [Telegram Serverless](https://core.telegram.org/bots/serverless):<br>no server, no polling, no relay.**

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Telegram Serverless](https://img.shields.io/badge/Telegram-Serverless-2CA5E0.svg)](https://core.telegram.org/bots/serverless)
[![Mini App](https://img.shields.io/badge/Telegram-Mini%20App-2CA5E0.svg)](https://core.telegram.org/bots/webapps)
[![Persian / Shamsi](https://img.shields.io/badge/Persian%20%2F%20Shamsi-supported-success.svg)](#-features)

🤖 **Live bot:** [@countingdownformebot](https://t.me/countingdownformebot) ·
📱 **Open the app:** [t.me/countingdownformebot?startapp](https://t.me/countingdownformebot?startapp) ·
🇮🇷 **فارسی:** [README.fa.md](README.fa.md)

<table>
  <tr>
    <td align="center"><img src="docs/images/home-fa.png" width="240" alt="Persian home screen"><br><sub>Home — Persian &amp; Shamsi</sub></td>
    <td align="center"><img src="docs/images/add-fa.png" width="240" alt="Add countdown form"><br><sub>Add a countdown</sub></td>
    <td align="center"><img src="docs/images/home-en.png" width="240" alt="English home screen"><br><sub>English &amp; Gregorian</sub></td>
  </tr>
</table>

</div>

Track exams, birthdays, trips and anything else you're counting down to — from a graphical Mini App inside Telegram or plain bot commands — and get reminded automatically as the day approaches. Persian (فارسی) and English, Shamsi (Jalali) and Gregorian calendars, side by side.

> **به فارسی:** این یک ربات شمارش معکوس برای تلگرام است؛ با یک مینی‌اپ گرافیکی شبیه Hurry که داخل خود تلگرام باز می‌شود. فارسی و انگلیسی، تقویم شمسی و میلادی، ساعت اختیاری برای هر رویداد، تولدهای سالانه و یادآوری خودکار ۳۰، ۱۴، ۷، ۳، ۱ و ۰ روز قبل. کل پروژه روی سرورلس تلگرام اجرا می‌شود؛ یعنی هیچ سروری لازم نیست و ربات وقتی کاری نیست هیچ مصرفی ندارد. راهنمای کامل فارسی: [README.fa.md](README.fa.md)

---

## ✨ Features

- **Graphical Mini App** — large gradient countdown cards, soonest first, with a live ticking day/hour/minute/second counter, in the style of the Hurry app.
- **Add, edit, delete in the app** — title, category (Exam, Birthday, Holiday, Concert, Trip, Other), color picker with live preview, date picker, optional time of day, and a repeats-every-year toggle. Saves apply instantly without the app closing.
- **Persian + English, Shamsi + Gregorian** — full RTL Persian UI with Persian numerals, Jalali date entry (including Jalali birthdays with Esfand-30 leap-year fallback), and one-tap language/calendar toggles. New users default to Persian + Shamsi.
- **Optional time of day** — countdowns can carry an `HH:MM` time; cards tick to the exact moment.
- **Yearly birthdays** — repeat automatically, in either calendar.
- **Automatic reminders** — 30, 14, 7, 3, 1 and 0 days before (from 09:00 Asia/Tehran), plus **1 hour before** and **at the exact time** for timed countdowns. Each reminder is sent once, deduplicated in the database.
- **Per-user lists** — every chat has its own countdowns, language and calendar preferences. Anyone can use the bot.
- **Commands too** — everything also works from chat commands (see [Commands](#-commands)), including Shamsi dates like `/add 1405-10-15 امتحان ریاضی`.
- **Zero idle cost** — event-driven end to end. Nothing polls, nothing stays awake; code runs only when a message arrives, the Mini App calls an endpoint, or the reminder schedule fires.

## 🏗️ Architecture

Everything runs on **Telegram Serverless** (`@tgcloud/cli`): bot handlers, Mini App endpoints and static hosting, an SQLite-backed database, and cron-scheduled tasks — all inside Telegram's infrastructure.

```mermaid
flowchart LR
    U[User in Telegram] -->|message / command| H[handlers/message.js]
    U -->|opens Mini App| FE[dist/index.html<br/>static hosting]
    FE -->|Serverless.call list / op| EP[endpoints/list.js<br/>endpoints/op.js]
    CRON[cron: every minute] --> T[tasks/reminders.js]
    H --> DB[(SQLite database)]
    EP --> DB
    T --> DB
    H -->|Bot API| U
    T -->|reminder message| U
```

- **No server to rent or babysit.** Telegram routes each update to the matching handler; unmatched updates run nothing.
- **No polling.** An earlier version of this bot long-polled Telegram and a Cloudflare KV relay from a VM — it burned through free-tier quotas while idle and died whenever the process was reaped. The Serverless version is purely event-driven: like a doorbell, not checking the door every three seconds.
- **Identity is verified by the platform.** Mini App endpoints receive `ctx.initData.user` already validated by Telegram; there is no hand-rolled `initData` HMAC and no bot token in the code.
- **The database is built in.** Tables are declared in `tgcloud/schema.js`; schema changes are applied explicitly with `tgcloud migrate`, never silently on deploy.

### Project layout

```
.
├── tgcloud.jsonc            # static Mini App hosting + reminder cron schedule
├── dist/
│   └── index.html           # the Mini App (single self-contained page)
├── tgcloud/
│   ├── schema.js            # database tables (countdowns, chat_prefs, reminders_sent)
│   ├── handlers/
│   │   └── message.js       # every bot command + deep links + web_app_data
│   ├── endpoints/
│   │   ├── list.js          # Mini App initial load
│   │   └── op.js            # Mini App add / edit / delete
│   ├── tasks/
│   │   ├── reminders.js     # cron task: send due reminders (every minute)
│   │   └── seedImport.js    # one-time import from a legacy SQLite DB
│   └── lib/
│       ├── config.js        # MINI_APP_URL (set this to your own app URL)
│       ├── dates.js         # Jalali conversion, parsing, Tehran clock (pure)
│       ├── i18n.js          # help texts + countdown formatting (pure)
│       ├── logic.js         # deep-link decode, op validation, reminder logic (pure)
│       └── store.js         # database + Bot API layer
├── test/
│   └── lib.test.mjs         # unit tests for the pure lib modules
├── AGENTS.md                # platform orientation (from the tgcloud scaffold)
└── docs/
    └── tgcloud-sdk.md       # Serverless SDK reference (from the scaffold)
```

The pure modules (`dates.js`, `i18n.js`, `logic.js`) import nothing from the platform SDK, so they are unit-tested locally with plain Node. Only `store.js`, the handlers, endpoints and tasks touch `sdk`.

## 🚀 Deploy your own

You need a Telegram account and Node.js 18+. No server, no domain, no hosting bill.

1. **Create a bot** with [@BotFather](https://t.me/BotFather) (`/newbot`) and pick a name and username.
2. **Enable Serverless** for the bot: BotFather → your bot → **Serverless** → turn it on. In the same menu, open **CLI Access** and copy the CLI access token (form `app<id>:<secret>` — this is separate from the bot API token; never commit it).
3. **Clone and install:**

   ```bash
   git clone <this-repo>
   cd countdown-telegram-bot
   npm install
   ```

4. **Link the project to your bot** and paste the CLI access token when prompted:

   ```bash
   npx tgcloud login
   ```

5. **First deploy:**

   ```bash
   npx tgcloud push
   ```

   The push prints your Mini App URL, like `https://app<app_id>.tgcloud.ai/`.
6. **Point the bot at your app:** set `MINI_APP_URL` in [`tgcloud/lib/config.js`](tgcloud/lib/config.js) to that URL (the committed value belongs to the live bot above — forkers must change it), then push again:

   ```bash
   npx tgcloud push
   ```

7. **Create the database tables:**

   ```bash
   npx tgcloud migrate
   ```

8. **Wire up the entry points in BotFather** (owner-only settings):
   - **Menu button** — BotFather → your bot → Bot Settings → Menu Button (or `/setmenubutton`): set the text (e.g. `⏳ Countdowns`) and your Mini App URL, so the app opens from the button next to the message field.
   - **Main Mini App** — BotFather → your bot → MiniApps → **Main App**: enable it and paste the same URL. This adds the prominent **Launch app** button to the bot's profile and makes `https://t.me/<your_bot>?startapp` open the app directly. You can also upload preview screenshots/video there.
9. **Test it:** open your bot, send `/start`, tap **Open Countdowns**, add a countdown, close and reopen the app — the card should still be there, with no extra save step.

Optional: migrating data from an older SQLite version of the bot? `tasks/seedImport.js` imports `{prefs, countdowns, reminders_sent}` rows (old snake_case columns, insert-or-ignore, ids preserved):

```bash
npx tgcloud run tasks/seedImport '{"prefs":[{"chat_id":123456789,"lang":"fa","calendar":"jalali"}],"countdowns":[]}'
```

## 💬 Commands

| Command | What it does |
| --- | --- |
| `/start`, `/help` | Help text + **Open Countdowns** button |
| `/app` | Open the graphical Mini App |
| `/add 2027-01-15 Math exam` | Countdown to a date |
| `/add 1405-10-15 11:30 امتحان ریاضی` | Shamsi date, with optional time |
| `/birthday 03-14 Sara` | Yearly birthday (month/day follow your calendar setting) |
| `/list` | All your countdowns, soonest first |
| `/next` | Just the next one coming up |
| `/delete 3` | Delete countdown #3 (ids are shown in `/list`) |
| `/language fa` · `/language en` | Switch language |
| `/calendar shamsi` · `/calendar gregorian` | Switch calendar |

Dates with a year below 1700 are treated as Shamsi and converted. Times accept Persian digits too (`۱۱:۳۰`).

## 🔌 Mini App endpoint API

The front-end talks to two endpoints via `Telegram.WebApp.Serverless.call(name, input, callback)`. The caller's identity comes from platform-verified init data; the user id is the chat id.

### `list`

Input: `{}` → returns the caller's countdowns and preferences:

```json
{
  "items": [
    {"id": 1, "kind": "event", "title": "Math exam", "date": "2027-01-15",
     "month": null, "day": null, "category": "Exam", "color": "#5b8cff",
     "calendar": null, "time": "09:00"}
  ],
  "prefs": {"lang": "fa", "calendar": "jalali"}
}
```

### `op`

Applies one change and returns `{ok, message, items, prefs}` with the fresh list, so the client can reconcile server ids. Invalid input is refused with an `EndpointError` carrying a user-facing message.

<details>
<summary>Example payloads (add, edit, delete, batch)</summary>

```jsonc
// add (kind: "event" | "birthday"; time optional; Shamsi birthdays add
// "jalali_month" / "jalali_day" instead of relying on date)
{"action": "add", "kind": "event", "title": "Math exam", "date": "2027-01-15",
 "category": "Exam", "color": "#5b8cff", "time": "09:00",
 "lang": "fa", "calendar": "jalali"}

// edit (falls back to old_title/old_date if the id is not known yet)
{"action": "edit", "id": 1, "old_title": "Math exam", "old_date": "2027-01-15",
 "kind": "event", "title": "Physics exam", "date": "2027-01-20",
 "category": "Exam", "color": "#5b8cff", "time": null,
 "lang": "fa", "calendar": "jalali"}

// delete (falls back to title/date)
{"action": "delete", "id": 1, "title": "Math exam", "date": "2027-01-15",
 "lang": "fa", "calendar": "jalali"}

// batch (max 50) — used by the app's offline fallback queue
{"action": "batch", "items": [ /* add/edit/delete payloads */ ]}
```

</details>

Every op also saves the caller's `lang`/`calendar` preferences.

## 🗄️ Database schema

Declared in [`tgcloud/schema.js`](tgcloud/schema.js), applied with `tgcloud migrate`. No foreign keys (the platform runs with them off); integrity is enforced in app code.

| Table | Columns | Notes |
| --- | --- | --- |
| `countdowns` | `id`, `chat_id`, `kind` (`event`/`birthday`), `title`, `event_date`, `month`, `day`, `created_at`, `category`, `color`, `calendar`, `event_time` | Indexed on `chat_id` and `event_date`. Birthdays store month/day (+ `calendar='jalali'` for Shamsi birthdays) instead of a fixed date. |
| `chat_prefs` | `chat_id` (PK), `lang`, `calendar` | Defaults `fa` / `jalali`. |
| `reminders_sent` | `countdown_id`, `occurrence_date`, `days_before` (composite PK) | Reminder dedupe. `days_before` is 30/14/7/3/1/0, or `-60` (1 hour before) / `-100` (at time). |

## 🧪 Tests

```bash
npm test
```

Unit tests (`test/lib.test.mjs`, Node's built-in runner) cover the pure logic: Jalali conversion anchors and round-trips, date/time parsing, birthday wrap-around (including Feb 29 and Esfand 30), the Tehran clock, Persian/English formatting, deep-link decoding, op validation, and reminder due-windows.

## ⚙️ Configuration notes

- **Timezone:** reminder logic works in **Asia/Tehran** wall-clock (`tgcloud/lib/dates.js`: `tehranNow`, `REMINDER_HOUR = 9`, fixed UTC+03:30 offset — Iran abolished DST in 2022). The cron schedule itself is UTC (`* * * * *` in `tgcloud.jsonc`); the task converts. To run in another timezone, change the helpers in `dates.js` and the reminder hour.
- **Defaults:** new users start in Persian + Shamsi (`getPrefs` in `tgcloud/lib/store.js` and the `chat_prefs` column defaults).
- **Mini App URL:** `MINI_APP_URL` in `tgcloud/lib/config.js` — the only deployment-specific value in the code. Forkers must replace it with their own `app<id>.tgcloud.ai` URL after the first push.
- **Secrets:** none in the repo. The bot token never appears in code (the platform injects Bot API access), and the CLI access token lives in `.tgcloud/` (gitignored) or your environment.

## ⚠️ Limitations

- **Telegram Serverless is young** (launched December 2026). Pricing and usage quotas are not officially published yet; treat "free" as the current state, not a promise, and check BotFather before moving a busy bot.
- **JavaScript only, no npm packages at runtime** — modules may import only the platform `sdk` and project files. The front-end in `dist/` is a single self-contained HTML page for the same reason.
- **Platform lock-in:** handlers/endpoints use Telegram's SDK and the database lives in Telegram. The pure logic in `tgcloud/lib/` is deliberately platform-free to keep a future move cheap.
- Reminders are checked once a minute, so "at time" means within that minute.

## 🗺️ Roadmap ideas

- Per-user timezone instead of fixed Asia/Tehran.
- Shareable countdown cards / referral links via `?startapp=<code>`.
- More languages and calendars.
- A proper front-end source tree with a build step (today `dist/index.html` is hand-maintained as one optimized file).

## 🤝 Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). If you deploy your own instance, a link back is appreciated but not required.

## 📄 License

[MIT](LICENSE) © 2026 Shahin Saati
