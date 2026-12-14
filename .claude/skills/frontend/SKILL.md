---
name: frontend
description: xMender browser UI - xmender/web/static/ (app.js hash-routed vanilla JS, style.css, index.html, docs.js/docs.html, md.js, build.js, pwa.js/sw.js, icons), the h() DOM helper and UI helpers, CSP rules, the Odysseus look and palette tokens, and previewing logged-in pages with headless Chrome screenshots. Use before changing any file in xmender/web/static/ (except docs/*.md content, which is docs-maintenance), adding a page, form, step editor form or UI element, or taking UI screenshots.
---

# Frontend (`xmender/web/static/`)

## Structure

- Vanilla JS in a single `app.js` with hash routing (`ROUTES`). There is no
  framework, no bundler and no build step. Lint: `node --check <file>.js`.
- `index.html` loads `pwa.js`, `build.js`, `docs.js`, `md.js`, `app.js`;
  `docs.html` (public `/docs`, served by `app.py`) loads the same minus
  `app.js`. Static files are served from `/static/`.
- `build.js` (`XBuild`): commit footer from `/api/version`, shared by the app
  and `/docs`.
- PWA: `manifest.webmanifest` + `sw.js` are served at `/` by `app.py`;
  `pwa.js` registers the worker; icons come from `scripts/make-icons.sh`.
  `sw.js` is network-first for the shell and `/static/` and never caches
  `/api/`. A new static file the shell needs goes in its `SHELL` list.
- `md.js` (`XMd.render(text)` -> `div.md`): Discord-flavoured markdown for
  Dashboard posts (`postCard()`), so Discord prompts render the same. Built
  with textContent; links http(s) only, `target=_blank` + `noopener`. Never
  use it for untrusted HTML; it does not parse HTML.
- Inbox deep link `#/inbox/<tab>/<email id>` (post subjects link there):
  opens that card's run log, or pins it above the list via
  `GET /api/emails/{id}` when it is not in the loaded 50.
- Docs: `docs.js` (`XDocs.mount`) renders `static/docs/*.md` for both the
  modal (`openDocs(addr)` in app.js) and `/docs`. Link to a doc spot with
  `openDocs('section/heading-id')` or `docsLink(addr, text)`. Never put doc
  text in app.js; edit the `.md` files (`docs-maintenance` skill).

## Hard rules

- Build DOM only with `h(tag, attrs, ...children)`, which uses
  `textContent`. Never use `innerHTML` with server data.
- CSP is `script-src 'self'; style-src 'self'`. That means no inline
  `<script>`, no inline `style="..."` attributes and no `on*=` HTML
  attributes. Use CSS classes, and attach handlers through `h()`'s `onclick`
  etc.
- Reuse the existing UI helpers: `api()` (sends the `x-xmender: 1` header),
  `toast()`, `withBusy()`, `modal()`, `confirmDialog()`, `field()`,
  `switchEl()`, `page()`, `modelSelect()`, `holdToReveal()`.
- Gmail addresses and the Anthropic key are shown masked; the
  hold-to-reveal eye exists only on Integrations. Never add another reveal.
- Follow-ups: `stepAsk()` (Ask button / session chip on run-log lines; the
  mail card ignores clicks inside `.step-ask`), `askModal()`, and the
  `#/sessions` / `#/sessions/ID` views (`viewSessions`, `viewSession`).
- Prompt helper: `instructionsField(c, placeholder, hint, env)` adds the
  **Prompt helper** button; `promptHelper()` is its modal (CURRENT aqua vs
  NEW lime, `.ph-*` classes). `env.taskName()` reads the unsaved name.
- Settings → Profile: `profileCard()` / `drawProfile()` (first-name rows
  `.name-row`: primary radio, hidden checkbox disabled on the primary, ↑ and
  ✕), `countrySelect()` (countries come from `GET /api/me/profile`).
- Step editor: per step type `STEP_DEFAULTS`, `STEP_FORMS`, `STEP_NAME_BASE`,
  `STEP_OUTPUTS`; conditions `COND_OPS`; placeholders `EMAIL_FIELDS` (must
  equal the backend list; `test_docs.py` checks). Chain helpers
  `chainOrder`, `chainSteps`, `chainDescendants`. Semantics: `task-engine`
  skill.

## Look and feel

Follows **Odysseus** (the user may have a slightly modified local checkout to
use as reference, read-only; ask where): dark panels, a 240px sidebar shell,
the Fira Code font (self-hosted, OFL licence in `licenses/`), rounded 12px
cards and a gradient wordmark.

Palette tokens are in `:root` in `style.css`:
- `--primary` #00f0ff, bright aqua
- `--secondary` #a6ff00, bright lime
- `--ternary` #e83cff, bright pink-purple
- `--danger`

Use the tokens, never hex literals in rules. Step colours follow the step
group automatically.

## Previewing logged-in views

No access to the user's browser. To preview without real auth, start a
scratch server (scratch `XMENDER_DATA_DIR`, port like 25899, never `./data`
or 25879) whose app sets `dependency_overrides[deps.optional_user]` to return
a seeded user, then screenshot with
`google-chrome-stable --headless=new --screenshot=... --virtual-time-budget=4000 "http://127.0.0.1:<port>/#/<route>"`.
Firefox headless also works. Keep such helper scripts in the scratchpad, not
the repo.
