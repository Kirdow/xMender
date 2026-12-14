---
name: task-engine
description: xMender tasks, step types and task chains - the StepDef registry (services/steps/), the step engine and shared step options (services/pipeline.py: name, when, on_error, negate, on_no_match), templates and placeholders (services/template.py), task chains (services/chains.py, chain planning in api/tasks.py), run statuses and the TaskRun log format. Use before reading or changing any of those files, before adding or changing a step type, condition, template modifier or chain rule, and when debugging why a task run stopped, skipped or errored.
---

# Tasks, steps and chains

A `Task` belongs to one Gmail integration and stores `steps` as a flat JSON
list: `[{"type": ..., "config": {...}, ...options}]`. The poller
(`integrations` skill) runs every enabled task of an inbox per new email.

## Step types (`services/pipeline.py`, `services/steps/`)

Each step type is a `StepDef` in its own module under `services/steps/`,
registered in `steps/__init__.py` (`REGISTRY`, step-picker order). `StepDef`
holds `label`, `group` (`filter` | `agent` | `action`), `uses_llm`,
`validate(cfg, vctx)`, `run(cfg, mail, ctx, state, entry)`, `outputs(cfg)`
(fields a named step exposes) and `refs(cfg)` (integration ids it uses;
blocks deleting them).

| type | group | behaviour |
|---|---|---|
| `filter_builtin` | filter | `services/filters.py`, Gmail-like fields; optional regex mode (`regex` package, per-search timeout) and attachment details |
| `filter_bulk` | filter | `services/signals.py`: List-Unsubscribe/List-Id, Precedence/Auto-Submitted/Feedback-ID, no-reply sender; outputs `signals` |
| `filter_gmail` | filter | Gmail inbox category and/or labels from `ParsedEmail.category`/`labels` (set by the poller from `FetchResult.gmail_meta`); errors if the server lacks `X-GM-EXT-1`; outputs `category`, `labels` |
| `filter_time` | filter | `services/timewindow.py`: days + HH:MM window in the step's zone, else `User.timezone`, else UTC; uses processing time, not the Date header |
| `filter_sender` | filter | first time / seen before / at least N in D days, from `RunContext.sender_seen` (the poller loads earlier `Email.created_at` for the same `sender_addr`); outputs `seen_count` |
| `filter_phishing` | filter | `services/signals.py`: auth fail (only the topmost `Authentication-Results` from `mx.google.com` is trusted), Reply-To domain mismatch, address in display name, protected-name mismatch, free mail; `min_signals` threshold; outputs `signals`, `count` |
| `filter_agent` | filter | LLM verdict; matches only if the reply ends with exactly `FILTER MATCH` |
| `template_post` | action | Discord embed from `title`/`body`/`footer` templates (`services/template.py`); no LLM |
| `classify_agent` | agent | picks one of the user's categories (enum via structured outputs) or `other`; unknown answers become `other`; outputs `label`, `reason` |
| `extract_agent` | agent | user-defined fields (`string`/`number`/`integer`/`boolean`/`date`) as JSON; structured outputs when supported, always coerced/validated in code; missing required field = error; outputs the field names |
| `http_post` | action | JSON (placeholders only inside strings; a lone `"{{x.y}}"` keeps its type) or text body to an HTTP integration; outputs `status` |
| `webhook_agent` | action | LLM writes the text; posted as an embed, colour `0x00FFFF`. Title per `title_mode`: unset = `xMender Notification`, `generate` = model's first line `Title: ...` (same call; missing line = default + warning), `template` = `title` template |
| `dashboard_agent` | action | Same prompt shape and `title_mode` as `webhook_agent` (`webhook_agent.write_text(dashboard=True)`), no Discord; unset title mode = no title. Queues a post in `RunState.posts` |
| `dashboard_post` | action | `title`/`body` templates, no LLM, no network; queues a post in `RunState.posts` (`dashboard_post.add_post`, cut to 256/8000 chars) |

Dashboard posts: `RunState.posts` (`{step, title, body}`) -> `RunResult.posts`
-> the poller writes `DashboardPost` rows next to the `TaskRun` (email CASCADE,
run/task SET NULL, `task_name` snapshot). `GET /api/posts`, `DELETE
/api/posts/{id}` in `api/dashboard.py`; the Dashboard's **Posts** section.

## Shared step options (engine-owned)

The engine (`pipeline.py`) owns the options every step shares. They are stored
only when not the default:
- `name`: `[a-z][a-z0-9_]{0,31}`, unique, not `email`. A named step's outputs
  land in `RunState.vars[name]` for later conditions and templates.
- `when`: `{step, field, op, value}`; run only if it holds, else outcome
  `skip`. Ops: `equals`, `not_equals`, `contains`, `in`, `not_in`, `is_set`,
  `is_empty`, and `matched` / `not_matched` (filters only, no `field`). It may
  only refer to earlier named steps.
- `on_error`: `continue` keeps going; the run ends `partial`.
- Filters only: `negate`, and `on_no_match: continue` (outcome `no-match`,
  `matched=false` recorded) instead of stopping. Every filter outputs
  `matched`.

## Templates (`services/template.py`)

`{{email.field}}` or `{{step.field}}` plus modifiers `clip:N`, `default:x`,
`oneline`, `upper`, `lower`, `plain`, `markdown`. Values are inserted as plain
text and never re-parsed. `{{email.body}}` depends on where it renders:
`scope_for(..., markdown=True)` (Markdown form) only for the **body** of
`template_post` and `dashboard_post`; titles, footers, `http_post` and
`webhook_agent`/`dashboard_agent` title templates get plain. `plain` /
`markdown` override that (looked up as `email["body:plain"]` /
`["body:markdown"]`, not valid paths), apply before other modifiers, only
work on `email.body`, and not both at once (`check()`/`parse()` refuse). Save-time `template.check()` rejects unknown paths; a path with no
value at run time renders empty and adds a `warning`. Renaming a step in the
editor rewrites later conditions and `{{old.` placeholders.

## Run status and log

Run status: `completed`, `partial` (an error was continued past), `stopped`
(a filter ended the chain), `error`, or `skipped` (a task chain condition was
not met; no step ran).

Each step appends a log entry to `TaskRun.log` with these fields: `step`,
`type`, `label`, optionally `name`, `outcome` (`pass` | `no-match` | `stop` |
`skip` | `sent` | `error`), `detail`, and optionally `model`, `response`
(clipped), `warning`, `attachments` and `usage` (`input_tokens`,
`output_tokens`, `cost_nanousd`). The dashboard renders these entries as-is.

`call_llm` also stores the step's full prompt and reply in
`RunState.prompts[step]` (`{model, system, user, response, attachments}`;
`user` is the text part, attachments are names; `system` is
`Prompt.stored_system()`, with the profile swapped for `PROFILE_MARKER`). `RunResult.prompts` is
written by the poller as `StepPrompt` rows next to the `TaskRun`; follow-up
sessions (`llm-calls` skill) replay them. `GET /api/emails` adds per run
`ask_steps` (`followup.can_follow_up`: uses_llm and not skipped) and
`sessions` ([{id, step}]).

## Operator profile and hidden names (`services/profile.py`)

`RunContext.profile` (loaded by `accounts.run_context` from the encrypted
`User.profile`; None when empty) goes to every agent prompt builder
(`profile=ctx.profile`). Hidden first names must never leave or be stored:
- Every step that sends or posts text passes it through `ctx.redact()` first
  (Discord title/description/footer/`thread_name` incl. the subject, HTTP
  JSON strings and keys or text body, dashboard post title/body).
- `pipeline._redact_records` (end of `run_task`) is the safety net for what
  the poller stores: log `detail`/`response`/`warning`, prompt `response`s,
  `RunState.posts`. Step `vars` are not redacted (in memory only).
- Redaction is whole-word, case- and accent-insensitive (matched on NFD
  text), with an optional genitive `s`; replacement `[hidden name]`.

## Task chains (`services/chains.py`)

- `Task.depends_on_id` + `depends_on_status` (list of `chains.STATUSES`):
  run only after that task ended with one of the statuses. API shape:
  `depends_on: {task_id, status: [...]} | null`. `skipped` = the parent did
  not run (paused, or its own chain condition failed).
- Parent must use the same inbox; loops and chains over `MAX_DEPTH` are
  refused. Deleting a parent is 409.
- Saving a task plans every descendant (`_plan_dependents` in
  `api/tasks.py`): the editor sends `renames: {old: new}` (names as loaded vs
  now), `chains.apply_renames` rewrites `when.step` and `{{old.`
  placeholders (any nested string in `config`), and the inbox moves along.
  Descendants that still fail validation give a 409 with
  `detail: {message, broken: [{id, name, error}]}` unless `force: true`;
  then they get `Task.broken` (the error) and the poller skips them. Already
  broken ones do not trigger the 409. Any later save that validates a task
  (its own, or its parent's) clears `broken`. PUT returns
  `chain: {updated, paused, fixed}` (task names).
- A chained task inherits its ancestors' named step outputs:
  `validate_steps(inherited=...)` at save, `run_task(inherited=parent.vars)`
  at run time. Own step names may not reuse inherited ones.
- The poller runs parents before chained tasks (`chains.order`) and adds a
  log entry `{"step": 0, "type": "chain", ...}` (outcome `pass` or `skip`)
  as the first entry of a chained run; the dashboard shows step 0 as `↳`.
- Frontend: `chainOrder`, `chainSteps`, `chainDescendants` in `app.js`;
  `#/tasks/new?after=ID` prefills the chain (router strips `?...`).

## Adding a step type (checklist)

1. A module in `services/steps/` with its `StepDef`, added to `REGISTRY`.
   `validate` raises `StepConfigError` without the "Step N:" prefix; the
   engine adds it. `run` raises a domain error (`StepError`, `LLMError`, ...)
   on failure; filters return `Result(matched=...)`, others
   `Result(outcome="pass" | "sent", vars=...)`.
2. If it uses the LLM: a prompt builder in `services/prompts.py` that takes
   `profile=` and returns `Prompt(..., profile_block=)`, called via
   `steps.base.call_llm` (records usage). Load the `llm-calls` skill first.
   If it sends or posts text: pass every outgoing string through
   `ctx.redact()` (see above).
3. In `app.js`: `STEP_DEFAULTS`, `STEP_FORMS`, `STEP_NAME_BASE`, and
   `STEP_OUTPUTS` if it has outputs. Colours follow the group automatically.
   Load the `frontend` skill for UI rules.
4. In `docs/steps.md`: a `### <label> {#<type>}` section (settings, outputs)
   and a row in the summary table. The editor's `?` button opens it. Load the
   `docs-maintenance` skill; `tests/test_docs.py` enforces this.
5. Tests in `tests/test_services.py` (validation and run, LLM mocked).
