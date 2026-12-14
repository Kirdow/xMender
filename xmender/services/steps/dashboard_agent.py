"""Dashboard (Agent): the model writes a post for the user's own Dashboard.

Same prompt shape and title modes as Webhook (Agent), so instructions can be
reused; the default title mode posts without a title.
"""

from __future__ import annotations

from typing import Any

from ..gmail import ParsedEmail
from .base import (
    Result, RunContext, RunState, StepDef, ValidateContext, validate_attachments,
    validate_instructions, validate_model,
)
from .dashboard_post import add_post
from .webhook_agent import validate_title_mode, write_text


def _validate(cfg: dict[str, Any], vctx: ValidateContext) -> dict[str, Any]:
    return validate_title_mode(cfg, vctx, validate_attachments(cfg, {
        "instructions": validate_instructions(cfg),
        "model": validate_model(cfg, vctx),
    }))


def _run(cfg: dict[str, Any], mail: ParsedEmail, ctx: RunContext, state: RunState,
         entry: dict[str, Any]) -> Result:
    title, body = write_text(cfg, mail, ctx, state, entry, dashboard=True)
    add_post(state, entry, ctx.redact(title) if title else None, ctx.redact(body))
    return Result(outcome="sent", detail="posted to the Dashboard")


STEP = StepDef(
    type="dashboard_agent", label="Dashboard (Agent)", group="action",
    validate=_validate, run=_run, uses_llm=True,
)
