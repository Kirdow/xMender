"""Template post (Dashboard): a post on the user's own Dashboard, filled from
templates. No LLM, no network."""

from __future__ import annotations

from typing import Any

from .. import template
from ..gmail import ParsedEmail
from .base import Result, RunContext, RunState, StepDef, ValidateContext, clip
from .template_post import validate_template

# What is stored per post; longer text is cut with "…".
TITLE_LIMIT = 256
BODY_LIMIT = 8000


def add_post(state: RunState, entry: dict[str, Any], title: str | None, body: str) -> None:
    """Queues a dashboard post; the poller stores it next to the run."""
    state.posts.append({
        "step": entry["step"],
        "title": clip((title or "").strip(), TITLE_LIMIT - 1),
        "body": clip(body.strip(), BODY_LIMIT - 1),
    })


def _validate(cfg: dict[str, Any], vctx: ValidateContext) -> dict[str, Any]:
    return {
        "title": validate_template(cfg, "title", vctx, limit=500),
        "body": validate_template(cfg, "body", vctx, required=True),
    }


def _run(cfg: dict[str, Any], mail: ParsedEmail, ctx: RunContext, state: RunState,
         entry: dict[str, Any]) -> Result:
    # Only the body renders Markdown; {{email.body}} follows suit.
    scopes = {md: template.scope_for(mail, state.vars, markdown=md) for md in (False, True)}
    warnings: list[str] = []
    parts = {}
    for key in ("title", "body"):
        text, w = template.render(cfg.get(key) or "", scopes[key == "body"])
        parts[key] = ctx.redact(text)
        warnings += w
    if warnings:
        entry["warning"] = "; ".join(dict.fromkeys(warnings))
    entry["response"] = clip(parts["body"])
    add_post(state, entry, parts["title"], parts["body"])
    return Result(outcome="sent", detail="posted to the Dashboard")


STEP = StepDef(
    type="dashboard_post", label="Template post (Dashboard)", group="action",
    validate=_validate, run=_run,
)
