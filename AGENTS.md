# AGENTS.md

Guidance for coding agents working on xMender: an AI-agent based everyday
automation service. Today it watches Gmail inboxes over IMAP, runs each new
email through user-defined **tasks** (filters + LLM agent steps), and posts
results to Discord webhooks. Users reach it through a browser UI.

This file holds only what every task needs. Area knowledge lives in skills.

## Skills: load before touching an area

Load every skill whose area a task touches **before** reading or editing the
code (Claude Code: Skill tool; other agents: read the file). They hold the
invariants, pitfalls and checklists for that area; skipping them causes
regressions this file does not warn about.

| Area | Skill (`.claude/skills/<name>/SKILL.md`) |
|---|---|
| Step types, `pipeline.py`, step options/conditions, templates, task chains, run status, `TaskRun.log` | `task-engine` |
| `llm.py`, `prompts.py`, `followup.py`, agent steps, `call_llm`, pricing, API usage/cost | `llm-calls` (+ global `claude-api` skill) |
| Integrations (Gmail, Discord, HTTP, Anthropic key), `poller.py`, `gmail.py`, `discord.py`, `http_hook.py`, masking | `integrations` |
| `xmender/api/*`, `deps.py`, CSRF/auth/sessions, users, admins, permissions, user settings | `api-auth` |
| Anything in `xmender/web/static/` (UI, CSS, PWA, screenshots) | `frontend` |
| Operator profile (`services/profile.py`, `api/profile.py`), hidden-name redaction | `task-engine` + `llm-calls` + `api-auth` |
| Anything a user can see: labels, limits, defaults, errors, behaviour | `docs-maintenance` |

**User docs are part of every change.** The end-user docs in
`xmender/web/static/docs/` (in-app Docs modal and public `/docs` page) must
stay accurate. Any change that alters user-visible behaviour, labels, limits,
defaults or error text updates the affected docs in the same commit, with the
`docs-maintenance` skill loaded. `tests/test_docs.py` catches part of the
drift.

## Commands

```bash
scripts/setup.sh                                   # create .venv, install deps, copy .env.example -> .env
.venv/bin/pip install -r requirements-dev.txt      # adds pytest
.venv/bin/python -m pytest -q                      # full suite (~1 s)
.venv/bin/python -m pytest tests/test_services.py::test_validate_steps -q   # single test
.venv/bin/python -m xmender                        # run (127.0.0.1:25879 by default)
node --check xmender/web/static/app.js             # only "lint" for the frontend
XMENDER_DATA_DIR=<scratch> .venv/bin/alembic revision --autogenerate -m "describe change"
```

- No formatter or linter is configured. Match the surrounding style.
- Tests in `tests/test_api.py` share one session-scoped app, database and
  logged-in admin client and depend on running in file order (for example
  `test_poller_processes_new_mail` needs the integrations created by
  `test_integrations_and_tasks`). A single test there can fail for that
  reason alone; run the whole file.
- **Never run against the real `./data` or port 25879.** The user runs a live
  instance from this directory with real credentials in `data/` and `.env`.
  For manual runs, set `XMENDER_DATA_DIR` to a scratch directory and
  `XMENDER_PORT` to something like 25899. `tests/conftest.py` already points
  tests at a temp dir. Unsafe `/api/*` requests need header `x-xmender: 1`.

## Architecture

```
xmender/
  __main__.py     entry: umask 077, logging, uvicorn
  app.py          FastAPI factory: lifespan (migrations -> admin bootstrap -> poller), CSRF/security-header middleware, static mount, /docs, PWA routes, /api/version
  config.py       Settings from env + .env (cached)
  db.py           engine (SQLite WAL pragmas), session_scope(), get_db dependency, run_migrations()
  models.py       ORM models, PERMISSIONS, as_utc()
  security.py     argon2 hashing, session tokens, Fernet encrypt()/decrypt()
  masking.py      mask_email() and key masking for the UI
  bootstrap.py    built-in `admin` account + temp password on stdout
  version.py      git commit of the running instance (build footer)
  api/            one router per area: auth, users (admin), integrations, tasks, dashboard, sessions,
                  profile (the user's own profile)
  services/       blocking domain logic: gmail, discord, http_hook, llm, pricing, usage, prompts,
                  filters, signals, timewindow, template, pipeline, chains, accounts, poller,
                  followup (follow-up questions about a run's agent step)
                  prompt_help (prompt helper: model rewrites an agent step's instructions)
                  htmltext (email HTML -> Markdown + plain body; used by gmail.parse_email)
                  profile (personal details for agent prompts; hidden first names redacted
                  from everything sent or stored)
  services/steps/ one module per step type, REGISTRY in __init__.py
  web/static/     index.html, app.js, style.css, build.js, fonts, icons (no build step)
                  md.js: Discord-style markdown for Dashboard posts
                  docs.js + docs.html + docs/*.md: user docs (modal and /docs)
                  PWA: manifest.webmanifest + sw.js + pwa.js
migrations/       Alembic (render_as_batch=True so ALTERs work on SQLite)
deploy/           systemd unit template; scripts/install-service.sh fills @USER@/@GROUP@/@DIR@
```

Flow: the poller fetches new Gmail mail -> stores `Email` -> runs each enabled
task's steps -> writes `TaskRun` (+ `StepPrompt`, `ApiUsage`, `DashboardPost`) ->
actions post to Discord, HTTP or the user's Dashboard. Follow-up sessions
(`api/sessions.py`) replay a stored `StepPrompt` to the model with the user's
questions. The browser UI configures integrations and tasks and shows runs.

## Rules that apply everywhere

### Python
- Python 3.11+ (developed on 3.14). Every module starts with
  `from __future__ import annotations` and a module docstring.
- Use type hints throughout, 4-space indent, lines up to about 100 columns.
- Services are blocking, synchronous code. Async API handlers call them with
  `await asyncio.to_thread(...)`.
- Keep network calls (LLM, Discord, IMAP, HTTP) **outside** DB transactions:
  read what you need in one `session_scope()`, do the slow I/O, then write in
  a new `session_scope()`.
- Services raise a user-presentable domain error (`GmailError`,
  `DiscordError`, `LLMError`, `StepConfigError`). Routers turn it into
  `HTTPException(400, str(e))`. Error text is shown directly in the UI, so
  write it for end users.
- Call services through the module (`gmail.test_imap(...)`), not via
  `from ... import func`, so tests can `monkeypatch.setattr(gmail, "test_imap", ...)`.
- Secrets never leave the API and are never logged. `httpx`/`httpx2` are set
  to WARNING because request URLs contain webhook tokens. Never log secrets or
  webhook URLs.

### Frontend trip-wires
No `innerHTML` with server data (build DOM with `h()`), and CSP forbids inline
`<script>`, `style="..."` and `on*=` attributes. Use palette tokens, never hex
literals. Details: `frontend` skill.

### Data and schema
- The default database is SQLite at `data/xmender.db` (WAL). Any SQLAlchemy
  URL works via `XMENDER_DATABASE_URL`. `run_migrations()` runs Alembic
  `upgrade head` on every start.
- **Any model change needs a migration.** Autogenerate against a scratch
  `XMENDER_DATA_DIR` (command above), review it, and commit it. Never
  `create_all`.
- SQLite returns naive datetimes. Everything is stored as UTC, so wrap reads
  in `as_utc()` before comparing or serialising.
- JSON columns are not mutation-tracked. Reassign the whole value
  (`integ.config = {**integ.config, "k": v}`) instead of mutating in place.
- Secrets are Fernet-encrypted with `XMENDER_SECRET_KEY`, or else
  `data/secret.key` (created on first use, mode 0600). Losing it makes stored
  secrets unreadable. Operator topics (backups, moving hosts) are in README.

### Config
- New settings go in `config.Settings` / `get_settings()`, using the
  `XMENDER_` prefix. Document them in `.env.example` (commented out if
  optional) and in the README table.
- `.env` is git-ignored. The real environment overrides `.env`.

### Keeping guidance current
When a change alters an invariant, file name or workflow described in a
skill or here, update that skill or this file in the same commit. Put
area-specific knowledge in the matching skill, not here.

## Git conventions
- Commit subject: `<type>: <message>`, at most 42 characters. Types are
  `add`, `remove`, `fix`, `chore`, `ci`, `docs`.
- Longer bodies go on line 3 onward, in the same `type: message` form.
- No emojis.
- End every commit with exactly
  `Co-authored-by: Claude Opus 5.5 <noreply@anthropic.com>` (adjust the model
  name and version to the agent actually used). The user stays the author;
  never set the agent as author or committer.
- Work happens on `master`; the remote `origin` is
  `git@github.com:Kirdow/xMender.git`.

## Agent access and permissions

Has access to, and may do:
- Read and write everything in this repository. Create and run the `.venv`.
  Run tests.
- Run the app locally on a scratch data dir and port.
- Make local commits, following the conventions above.
- Read the user's local Odysseus checkout, if any, as a style reference
  (read-only; do not modify it).
- Search the web and fetch docs, for example Discord API docs and Anthropic
  docs via the `claude-api` skill.
- Use headless Chrome (`google-chrome-stable`) and Firefox for screenshots.
  Node is available for `node --check`.

Does not have access to, or must not do without asking:
- **No real credentials.** There is no Gmail account or app password, no
  Discord webhook and no Anthropic API key. IMAP, SMTP, Discord and Anthropic
  behaviour is verified only through mocks. Real-world failures (like the
  Discord username rejection) surface only when the user tests, so ask the
  user to try it and paste the exact error.
- **No sudo.** Installing or restarting the systemd unit
  (`scripts/install-service.sh`, `systemctl`) is the user's job. The user's
  global rules require one batched `sudo -A bash -c '...'` and halting with
  instructions to run `askpass-manager set` if sudo itself fails.
- **The user's live instance is off limits:** `./data`, `.env`, and the
  service on port 25879. Don't read secrets from them, don't modify them and
  don't restart the service. Ask the user to restart after changes.
- Pushing to `origin`, opening PRs, or rewriting history are not
  pre-authorised. Ask first.
- No access to the user's browser session. UI checks use headless
  screenshots only.
