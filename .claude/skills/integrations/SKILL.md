---
name: integrations
description: xMender integrations and mail ingest - the Integration table (gmail, discord, http, anthropic), secrets/hints/masking, live save checks, api/integrations.py, services/gmail.py (IMAP/SMTP, X-GM-EXT-1 labels and categories, body parsing), services/htmltext.py (email HTML -> Markdown/plain), services/poller.py (polling loop, cursor, batch, task runs), services/discord.py (webhook URLs, embeds, 429/forum handling) and services/http_hook.py (outbound HTTP webhooks, SSRF guard), masking.py. Use before reading or changing any of those, adding an integration kind or field, or debugging Gmail polling, Discord posting or webhook delivery.
---

# Integrations and mail processing

## Integration table

All live in the `Integration` table, keyed by `kind` (`gmail` | `discord` |
`http` | `anthropic`):
- `config` (JSON): non-secret settings.
- `secret`: Fernet ciphertext (`security.encrypt()`/`decrypt()`).
- `state` (JSON): runtime data. For Gmail this is the IMAP cursor
  `uidvalidity`/`last_uid`, `last_polled_at`, `last_error` and `pending`.

Rules:
- Each user has at most one `anthropic` row; `gmail`, `discord` and `http`
  can have several. (Anthropic/LLM details: `llm-calls` skill.)
- Every save runs a live check first. Gmail does an IMAP login, plus SMTP if
  sending is on; nothing is sent. Anthropic lists models, which costs nothing.
  Discord posts a real test message, so the user must choose
  `test: "send" | "skip"`.
- Gmail and Discord **Name** fields are labels inside xMender only. The
  Discord name is deliberately *not* sent as the webhook `username`; messages
  use the webhook's own Discord name and avatar. Gmail **Display Name** is
  reserved for a future From header. SMTP is currently only login-tested: no
  feature sends email yet.
- Secrets never leave the API: responses carry hints only (`key_hint`,
  `url_hint`). On edit, a blank secret field means "keep the stored one".
- Connected Gmail addresses and the Anthropic key are masked in the UI
  (`masking.py`: `j*****e+tag@gmail.com`, `sk-ant-••••`). Only
  `GET /api/integrations` sends the full address (and `key_hint`) for the
  hold-to-reveal eye (`holdToReveal()` in `app.js`); every other endpoint
  sends `mask_email()` output. Never add a reveal outside Integrations.
- An integration referenced by a task cannot be deleted (409); steps report
  their references through `StepDef.refs`.

## HTTP webhooks (`services/http_hook.py`)

The secret is JSON `{"url", "headers"}`; `config.method` is POST or PUT. Save
offers `test: "send" | "skip"`; skip still checks the address. Every address
the host resolves to must be public unless `XMENDER_HTTP_ALLOW_PRIVATE`
(loopback, RFC 1918, link-local and 100.64/10 count as private). Requests
connect to the checked IP with `Host` and TLS `sni_hostname` set to the real
host, so DNS rebinding cannot reach internal addresses. No redirects. Errors
and logs name only the host, never the URL or header values.

## Discord (`services/discord.py`)

- `parse_webhook_url` accepts legacy hosts (`discordapp.com`, `canary`,
  `ptb`) and `/api/vNN` paths, and normalises to
  `https://discord.com/api/v10/webhooks/{id}/{token}`. An optional
  `?thread_id=` is kept.
- `send_embed` sends with `?wait=true` and handles 429 `retry_after`. On
  Discord error 220001 (forum channel) it retries with `thread_name`.
- On a 400 it flattens Discord's nested `errors` object into readable
  `field.path: message` text.
- Posts always send `allowed_mentions: {"parse": []}`.
- Do not switch to Components V2 (`IS_COMPONENTS_V2` /
  `?with_components=true`): those messages cannot contain embeds.
- Never log webhook URLs (they contain the token); `httpx`/`httpx2` loggers
  stay at WARNING for that reason.

## Email body (`gmail.parse_email`, `services/htmltext.py`)

- The **HTML part wins** over text/plain (senders' plain parts are often
  cut-down templates: no names, amounts or tables). `_bodies()` falls back to
  the plain part when there is no HTML or the HTML has fewer than
  `_THIN_HTML_SHARE` (25 %) of its words (image-only mail).
- `htmltext.convert()` parses once and renders two forms:
  `ParsedEmail.body` (plain: filters, snippet, plain placeholders) and
  `ParsedEmail.body_md` (Markdown, `""` when the body is not from HTML).
  `ParsedEmail.markdown` = `body_md or body`. Agent prompts use `markdown`.
- Dropped: head/style/script, inline-style hidden elements (`display:none`,
  `visibility:hidden`, `opacity:0`, `max-height:0`+`overflow:hidden`,
  `hidden` attr) and alt-less/1px images. **Not** `font-size:0`: MJML layout
  wrappers use it with visible children.
- Only leaf tables that look like data (th cells, or >= 2 rows with >= 2
  filled cells) become tables; nested layout tables flatten. URLs are never
  shortened (the user decided this: no way to tell tracking from real links).
- Nesting deeper than `_MAX_DEPTH` folds into its ancestor, so hostile HTML
  cannot exhaust recursion.

## Mail processing (`services/poller.py`)

- `Poller._loop` polls every Gmail integration every
  `XMENDER_POLL_INTERVAL_MINUTES`, starting immediately at startup.
  `POST /api/poll` triggers the same thing for one user. A per-integration
  `asyncio.Lock` prevents overlapping polls.
- `poll_integration()` is blocking and runs through `asyncio.to_thread`:
  1. `gmail.fetch_new` opens INBOX read-only with `BODY.PEEK[]`, so mail is
     never marked as read. When the server advertises `X-GM-EXT-1` it also
     fetches `X-GM-LABELS` and runs one `X-GM-RAW "category:..."` search per
     category over the fetched UID range (`FetchResult.gmail_meta`); a
     failed search only leaves the category unknown.
  2. A missing cursor or a changed UIDVALIDITY resets the cursor to "now"
     without processing, so only mail arriving after connect is handled.
  3. At most `XMENDER_POLL_BATCH_SIZE` messages are processed per poll.
  4. Each message is parsed and stored as an `Email` (with `raw`: the
     zlib-compressed message, deferred column, for follow-ups); the unique key
     `(integration_id, uidvalidity, uid)` makes re-fetches harmless.
  5. The cursor advances per message.
  6. Each enabled task for that inbox runs, parents before chained tasks
     (`chains.order`), and writes a `TaskRun` (plus `StepPrompt`, `ApiUsage` and
     `DashboardPost` rows). Task
     and chain semantics: `task-engine` skill. Tasks with `Task.broken` set
     are skipped.
- Network calls (IMAP, LLM, Discord, HTTP) stay outside DB transactions:
  read in one `session_scope()`, do the I/O, write in a new one.

## Testing

No real Gmail, Discord or webhook credentials exist. Verify through mocks
(`monkeypatch.setattr(gmail, "test_imap", ...)` etc.); real-world failures
surface only when the user tests, so ask them to try it and paste the exact
error. `tests/test_api.py::test_poller_processes_new_mail` depends on
integrations created by earlier tests in that file.
