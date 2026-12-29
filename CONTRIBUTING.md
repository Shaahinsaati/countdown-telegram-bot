# Contributing

Thanks for helping improve Countdown! Issues and pull requests are welcome, in English or Persian.

## Setup

You need Node.js 18+. To run the unit tests, that's all:

```bash
git clone <this-repo>
cd countdown-telegram-bot
npm install
npm test
```

To deploy your own instance for manual testing, follow [Deploy your own](README.md#-deploy-your-own) in the README — you'll need your own bot with Telegram Serverless enabled and its CLI access token. Never commit that token (or any token): `.tgcloud/` is gitignored, keep it that way.

## Code layout rules

These come from the Telegram Serverless platform; breaking them breaks the deploy:

- **Relative imports must end in `.js`** — `import { getPrefs } from '../lib/store.js'`, not `'../lib/store'`.
- **Runtime code imports only `sdk`** (and `sdk/db`) plus project modules inside `tgcloud/`. No npm packages, no filesystem at runtime.
- **Keep the pure logic pure.** `tgcloud/lib/dates.js`, `i18n.js` and `logic.js` must not import `sdk` — that's what makes them unit-testable with plain Node. Database and Bot API access belongs in `tgcloud/lib/store.js`, handlers, endpoints and tasks.
- **Every database call is async** — always `await` (`.all()`, `.get()`, `.run()`, …).
- **No foreign keys** in `tgcloud/schema.js`; the platform runs with them off. Enforce integrity in app code. Schema drops go through `.deprecated('reason')`, and schema changes are applied with `npx tgcloud migrate`, never by editing a deployed database by hand.
- **Handlers, endpoints and tasks are one level deep** (`tgcloud/handlers/message.js`, not nested folders). Endpoint names are letters/digits/`_`, not starting with a digit.
- The Mini App front-end is `dist/index.html`, a single self-contained page. Keep it that way: no external scripts or fonts besides Telegram's official `telegram-web-app.js`, and talk to the backend only through `Telegram.WebApp.Serverless.call`.

See [AGENTS.md](AGENTS.md) and [docs/tgcloud-sdk.md](docs/tgcloud-sdk.md) for the full platform reference.

## Tests

```bash
npm test
```

Add or extend tests in `test/lib.test.mjs` for any change to the pure logic (dates, Jalali conversion, parsing, reminder windows, op validation). A bug fix should come with a test that fails before the fix.

## Pull requests

- Keep changes focused; one topic per PR.
- Describe what changed and how you tested it. For UI changes, include a screenshot.
- User-facing text exists in Persian and English — update both (`tgcloud/lib/i18n.js` and the Mini App) or note in the PR that a translation is missing.
- Don't commit deployment-specific values: your `MINI_APP_URL`, app id, tokens, or `.tgcloud/` state. The committed `MINI_APP_URL` points at the live bot; leave it as is unless you're the maintainer.
- Be kind in reviews. This is a small hobby project; correctness and simplicity beat cleverness.
