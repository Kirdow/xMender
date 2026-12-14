---
name: llm-calls
description: How xMender calls Claude and accounts for it - services/llm.py (complete(), list_models(), model fallbacks, structured outputs, attachments, refusals), services/prompts.py (prompt-injection hardening), steps/base.py call_llm, and API usage/cost tracking (services/pricing.py, services/usage.py, ApiUsage, the Usage page). Use before reading or changing any of those, adding an agent step or any new code path that calls the model, changing prompts, updating model prices, or debugging LLM errors, costs or usage numbers.
---

# LLM calls, prompts and usage

Before changing Claude API usage, also load the `claude-api` skill. SDK
signatures, model IDs and parameters drift; verify rather than recall.

## Client (`services/llm.py`)

- Uses the official `anthropic` SDK (v2.x, built on `httpx2`). Always pass
  `api_key=` explicitly so host environment credentials are never used.
- Model choices must come from `list_models()` (Models API, cached 10 min per
  key). Never hard-code selectable models. `complete()` refuses models the
  key cannot see.
- A step without its own model falls back to `User.default_model`.
- For the models in `_FALLBACK_MODELS`, `complete()` sends
  `betas=["server-side-fallback-2026-07-01"], fallbacks="default"`. It retries
  without the fallback if the API rejects that parameter.
- `ModelInfo` carries `structured_outputs`, `image_input` and `pdf_input`
  from the Models API `capabilities` (None if unreported).
- `complete(..., output_schema=)` sends `output_config.format` (json_schema)
  unless the model reports no support. If the API rejects the fallback or
  the schema, that feature is dropped once and the call retried;
  `LLMResult.structured` says whether the schema was enforced. Callers must
  validate the JSON either way.
- Agent steps may set `attachments` (`pdf` | `images` | `both`).
  `steps.base.call_llm(..., mail=mail)` then sends readable attachments as
  base64 `document`/`image` blocks before the text (max 5 files, 10 MB each,
  20 MB total; skipped if the model reports no `pdf_input`/`image_input`).
  Sent names go to the log entry's `attachments`, skipped ones to `warning`.
- A `stop_reason == "refusal"` result stops a filter and errors other agent
  steps.
- No `thinking` or `temperature` parameters are sent, because users can pick
  any model (and newer models reject explicit settings).
  `max_tokens = min(16000, model.max_tokens)`.
- `complete()` returns `LLMResult.usage`: one `UsageAttempt` per model that
  ran. With a fallback, `usage.iterations` is the billing record and each
  attempt bills at its own model's rates; earlier (declined) attempts are
  counted as billed. A refusal before any output is billed only for the
  categories in `pricing.BILLED_REFUSAL_CATEGORIES`.
- The Anthropic key is an `anthropic` integration (at most one per user);
  saving it lists models as the live check, which costs nothing.

## Prompt-injection hardening (`services/prompts.py`)

- Untrusted email text and the operator's instructions are each wrapped in
  tags carrying a per-call random nonce (`<email_{nonce}>`,
  `<user_instructions_{nonce}>`). The nonce is stripped from the content.
- `_security_rules()` states which block is instructions and which is data,
  and that the model has no tools. Reuse it for any new agent step.
- Attachment blocks are covered by rule 2 of `_security_rules()` and a note
  in the user text: they are untrusted email data.
- The email body is `mail.markdown` (HTML converted to Markdown, else the
  plain part), labelled `Body (converted from HTML to Markdown):` when it came
  from HTML. Capped at `BODY_CHAR_LIMIT`, with an explicit truncation note.
- `_email_block` is followed by `_delivery_block`: Gmail's SPF/DKIM/DMARC
  verdicts with their domains (`signals.auth_details`, topmost
  `mx.google.com` Authentication-Results only), outside the untrusted tags,
  plus a note that the operator is the recipient. Docs: `ai.md#delivery-checks`.

- The operator profile (`profile.Profile.prompt_block`, via
  `prompts.profile_section`) sits right after the security rules, in
  `<operator_profile_{nonce}>` tags, marked trusted and "for good measure,
  in case they are needed ... not guaranteed to be needed" (the user asked
  for that wording; keep it). It names primary/hidden first names; with
  hidden names a rule forbids writing them (`[hidden name]` instead). Every
  builder takes `profile=` and sets `Prompt.profile_block`; stored prompts use
  `Prompt.stored_system()` (`PROFILE_MARKER` instead of the block), so no
  profile data is saved with runs. Docs: `ai.md#profile`, `account.md#profile`.

## Follow-up sessions (`services/followup.py`, `api/sessions.py`)

- Replays the step: original system prompt + a `FOLLOW-UP MODE` section
  (run is over, neutral non-adversarial request to explain, old output
  format void, reasoning is a reconstruction), then user turn (stored text,
  attachments rebuilt from `Email.raw` via `named_attachment_blocks`),
  assistant turn (stored reply), earlier Q/A, new question. Questions are
  wrapped in `<operator_followup_{nonce}>` (per-session nonce, stripped from
  content). `llm.complete(..., history=)` sends the earlier turns.
- `_with_profile` puts the user's **current** profile where
  `PROFILE_MARKER` is (or a "cleared since" note); answers are passed
  through `Profile.redact` before they are stored.
- Runs without a `StepPrompt` (older mail) get `_legacy_system`: subject,
  sender, snippet, logged reply, and a statement that the rest is missing.
- `FollowupSession.context` is a snapshot, so sessions survive deletion of
  the run, email or task (FKs are SET NULL).
- Usage is recorded with `source="followup"`, `task_name="Follow-up · <task>"`.
- Discord posts always send `allowed_mentions: {"parse": []}`.

## Prompt helper (`services/prompt_help.py`, `POST /api/tasks/prompt-help`)

- The task editor's **Prompt helper** asks a model to write/rewrite an agent
  step's instructions. Stateless: each call sends original, latest proposal
  (`draft`), earlier requests and the new request in one user turn; nothing
  is stored. No email is ever sent.
- `PROFILE_NOTE` (added to every step's "enforced" list) tells the helper
  that the step's model may get the operator profile, so it does not write
  personal details into instructions.
- `STEP_INFO` per agent step type: instruction limit (must match the step's
  `validate_instructions` limit), role, and what xMender's own prompt already
  enforces. Adding an agent step type with instructions: add it here too.
- Context is kept small on purpose (step role, settings, task step list) and
  the rules forbid adding requirements the operator did not ask for.
- JSON answer `{instructions, notes}` via `output_schema`, parsed with
  `extract_agent.parse_json`. Usage `source="prompt_help"`,
  `task_name="Prompt helper · <task>"`.

## API usage and cost (`services/pricing.py`, `services/usage.py`)

- The Models API has no prices, so `pricing._PRICES` holds the list prices
  (USD per MTok) with `PRICES_AS_OF`. When Anthropic changes prices or ships
  a model, update the table from the pricing page and bump the date. Model
  IDs are matched after stripping a `-YYYYMMDD` suffix.
- Every LLM attempt made by a task step becomes an `ApiUsage` row, written by
  the poller next to the `TaskRun`, even when the step later fails. Cost is
  stored at record time as integer nano-dollars (`cost_nanousd`, NULL if the
  price is unknown), so price changes never rewrite history. Never use floats
  for money server-side.
- `GET /api/usage?period=&tz=&scope=` summarises by model, task and day in the
  viewer's time zone; `scope=all` is admin-only. The Usage page shows it.
- **Any new code path that calls `llm.complete()` must record its usage too.**

## Testing

There is no real API key. Mock `llm.complete` / the SDK client in tests
(see existing agent-step tests in `tests/test_services.py`).
