---
name: api-auth
description: xMender HTTP API, auth and users - FastAPI routers in xmender/api/ (auth, users, integrations, tasks, dashboard), api/deps.py dependencies (current_user, admin_user, require, get_db), CSRF header and security-header middleware in app.py, session cookies, password/registration flow, users, admins, root account, permissions (models.PERMISSIONS), user settings and time zone. Use before adding or changing an endpoint, request/response shape, permission, login/session/password behaviour, admin feature or user setting.
---

# API, auth and users

## Request flow

- Unsafe `/api/*` requests (POST/PUT/PATCH/DELETE) must send the header
  `x-xmender: 1`. The middleware in `app.py` returns 403 otherwise. The
  frontend `api()` helper and the test client already send it.
- Auth uses a `xmender_session` cookie (HttpOnly, SameSite=Strict). The
  database stores only a SHA-256 of the token (`AuthSession`).
- Use these dependencies from `api/deps.py`:
  - `current_user`: blocks while `must_change_password` is set.
  - `admin_user`.
  - `require("integrations" | "tasks")`: admins pass automatically.
  - `optional_user`: base of `current_user`, also used by the auth state
    endpoint; overriding it is how scratch servers preview logged-in views
    (see `frontend` skill).
- `get_db` commits at the end of the request and rolls back on exception, so
  an `HTTPException` raised after a mutation undoes it.

## Router conventions

- One router per area in `xmender/api/`. Request bodies are Pydantic models
  defined next to their router. Responses are plain dicts built by
  `_x_dict()` helpers.
- Async handlers call blocking services via `await asyncio.to_thread(...)`,
  through the module (`gmail.test_imap(...)`) so tests can monkeypatch.
- Domain errors (`GmailError`, `DiscordError`, `LLMError`,
  `StepConfigError`, ...) become `HTTPException(400, str(e))`; the text is
  shown to end users as-is.
- Never return secrets: hints only (see `integrations` skill), and
  `mask_email()` for Gmail addresses outside `GET /api/integrations`.
- `api/sessions.py` (follow-up sessions, `current_user` only, owner checked
  per row) runs the whole flow in a thread with its own `session_scope()`s:
  read, then the LLM call, then write. Nothing is saved when the call fails.
- Timestamps go out with a UTC offset: `as_utc(x).isoformat()`, never a
  naive datetime (the UI would read it as local time).

## Users

- `User.is_root` marks the built-in `admin` (`bootstrap.py` prints a temp
  password on stdout at first start). It cannot be deleted or demoted, and
  only root may modify root.
- `is_admin` gives other users admin rights; they stay deletable.
- New permissions go in `models.PERMISSIONS`. The admin UI renders that list
  automatically (also document it in `docs/admin.md`; `test_docs.py` checks).
- `User.timezone` (IANA) is set from the browser on first sign-in
  (`ensureTimezone()` in `app.js`) and editable in Settings.
  `PUT /api/me/settings` updates only the fields sent.
- `User.profile`: the operator profile (`services/profile.py`), Fernet-
  encrypted JSON, NULL when empty. `GET/PUT /api/me/profile`
  (`api/profile.py`): GET returns `{profile, countries}`, PUT replaces the
  whole profile (`{}` clears it); `profile.validate` raises `ProfileError`
  (user-facing, 400). The phone keeps what the user typed (`input`) and the
  international form agents get (`number`). Never expose it to admins.
- Self-registration is the `registration_enabled` key in `AppSetting`
  (default `False`), read and written through `get_app_setting` /
  `set_app_setting`.

## Testing

`tests/test_api.py` shares one session-scoped app, database and logged-in
admin client, and tests depend on file order. Add new API tests in a sensible
place in that order, and run the whole file rather than single tests.
