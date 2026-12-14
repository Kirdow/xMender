"""Follow-up sessions: conversations with the model about one agent step of
a task run (services/followup.py)."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db, session_scope
from ..models import (
    Email, FollowupMessage, FollowupSession, StepPrompt, TaskRun, User, as_utc, utcnow,
)
from ..services import followup, llm, profile, usage
from ..services.accounts import anthropic_key
from .deps import current_user

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


class StartBody(BaseModel):
    run_id: int
    step: int = Field(ge=1)
    question: str = Field(min_length=1, max_length=followup.QUESTION_CHAR_LIMIT)
    model: str | None = Field(None, max_length=128)


class AskBody(BaseModel):
    question: str = Field(min_length=1, max_length=followup.QUESTION_CHAR_LIMIT)
    model: str | None = Field(None, max_length=128)


def _iso(dt: Any) -> str | None:
    return as_utc(dt).isoformat() if dt else None


def _msg_dict(m: FollowupMessage) -> dict[str, Any]:
    return {"id": m.id, "role": m.role, "text": m.text, "model": m.model, "usage": m.usage,
            "created_at": _iso(m.created_at)}


def _summary(s: FollowupSession, count: int) -> dict[str, Any]:
    return {
        "id": s.id, "title": s.title, "task_name": s.task_name, "step": s.step,
        "step_label": s.step_label, "step_type": s.step_type,
        "email_subject": s.email_subject, "email_sender": s.email_sender,
        "run_id": s.task_run_id, "email_id": s.email_id, "messages": count,
        "created_at": _iso(s.created_at), "updated_at": _iso(s.updated_at),
    }


def _full(db: Session, s: FollowupSession) -> dict[str, Any]:
    msgs = list(db.scalars(
        select(FollowupMessage).where(FollowupMessage.session_id == s.id).order_by(FollowupMessage.id)
    ))
    c = s.context or {}
    return {
        **_summary(s, len(msgs)),
        "context": {
            "full": bool(c.get("full")), "model": c.get("model"), "outcome": c.get("outcome"),
            "detail": c.get("detail"), "response": c.get("response"),
            "attachments": c.get("attachments") or [],
            # What the model was shown, for the "What the step saw" view.
            "system": c.get("system") if c.get("full") else None,
            "user": c.get("user") if c.get("full") else None,
        },
        "messages": [_msg_dict(m) for m in msgs],
    }


def _own(db: Session, user_id: int, session_id: int) -> FollowupSession:
    s = db.get(FollowupSession, session_id)
    if s is None or s.user_id != user_id:
        raise HTTPException(404, "Session not found.")
    return s


def _pick_model(wanted: str | None, ctx: dict[str, Any], default: str | None) -> str:
    model = (wanted or "").strip() or ctx.get("model") or default
    if not model:
        raise llm.LLMError("Pick a model: this step has none recorded and Settings has no default model.")
    return model


def _usage_dict(answer: followup.Answer) -> dict[str, Any] | None:
    if not answer.usage:
        return None
    costs = [a.cost_nanos() for a in answer.usage]
    return {
        "input_tokens": sum(a.tokens.prompt for a in answer.usage),
        "output_tokens": sum(a.tokens.output for a in answer.usage),
        "cost_nanousd": None if None in costs else sum(costs),
    }


def _save_answer(
    db: Session, s: FollowupSession, user_id: int, question: str, answer: followup.Answer,
) -> None:
    now = utcnow()
    db.add(FollowupMessage(session_id=s.id, role="user", text=question, created_at=now))
    db.add(FollowupMessage(session_id=s.id, role="assistant", text=answer.text, model=answer.model[:128],
                           usage=_usage_dict(answer), created_at=now))
    s.updated_at = now
    usage.record(db, user_id, (("followup", a) for a in answer.usage), task_id=s.task_id,
                 task_name=f"Follow-up · {s.task_name}"[:128], email_id=s.email_id)


def _start(user_id: int, body: StartBody) -> dict[str, Any]:
    with session_scope() as db:
        run = db.get(TaskRun, body.run_id)
        email = db.get(Email, run.email_id) if run else None
        if run is None or email is None or email.user_id != user_id:
            raise HTTPException(404, "Task run not found.")
        entry = next((e for e in run.log or [] if e.get("step") == body.step), None)
        if entry is None or not followup.can_follow_up(entry):
            raise HTTPException(400, "Follow-up questions work only on AI steps that ran.")
        user = db.get(User, user_id)
        key = anthropic_key(db, user_id)
        trace = db.scalar(select(StepPrompt).where(StepPrompt.task_run_id == run.id,
                                                   StepPrompt.step == body.step))
        ctx: dict[str, Any] = {
            "full": trace is not None,
            "model": (trace.model if trace else None) or entry.get("model"),
            "outcome": entry.get("outcome"), "detail": entry.get("detail") or "",
            "response": trace.response if trace else (entry.get("response") or ""),
            "attachments": list(trace.attachments or []) if trace else list(entry.get("attachments") or []),
            "step_label": entry.get("label") or entry.get("type"),
            "task_name": run.task_name,
        }
        if trace:
            ctx.update(system=trace.system, user=trace.user)
        else:
            ctx.update(email_sender=email.sender, email_subject=email.subject, snippet=email.snippet)
        raw = email.raw if trace and trace.attachments else None
        default_model = user.default_model if user else None
        prof = profile.load(user.profile) if user else None
        meta = dict(task_run_id=run.id, email_id=email.id, task_id=run.task_id, step=body.step,
                    task_name=run.task_name[:128], step_type=str(entry.get("type"))[:32],
                    step_label=str(ctx["step_label"])[:128], email_subject=email.subject,
                    email_sender=email.sender[:512])
    if not key:
        raise HTTPException(400, "Set up the Anthropic integration first.")
    nonce = followup.new_nonce()
    try:
        model = _pick_model(body.model, ctx, default_model)
        answer, notes = followup.ask(key, model, ctx, [], body.question, nonce, raw, prof)
    except llm.LLMError as e:
        raise HTTPException(400, str(e)) from e
    with session_scope() as db:
        s = FollowupSession(user_id=user_id, title=followup.title_for(body.question), context=ctx,
                            nonce=nonce, **meta)
        db.add(s)
        db.flush()
        _save_answer(db, s, user_id, body.question, answer)
        db.flush()
        return {**_full(db, s), "notes": notes}


def _ask(user_id: int, session_id: int, body: AskBody) -> dict[str, Any]:
    with session_scope() as db:
        s = _own(db, user_id, session_id)
        ctx = dict(s.context or {})
        msgs = list(db.scalars(select(FollowupMessage).where(FollowupMessage.session_id == s.id)
                               .order_by(FollowupMessage.id)))
        history: list[tuple[str, str]] = []
        pending: str | None = None
        for m in msgs:
            if m.role == "user":
                pending = m.text
            elif pending is not None:
                history.append((pending, m.text))
                pending = None
        raw = None
        if ctx.get("full") and ctx.get("attachments") and s.email_id:
            email = db.get(Email, s.email_id)
            raw = email.raw if email else None
        key = anthropic_key(db, user_id)
        user = db.get(User, user_id)
        default_model = user.default_model if user else None
        prof = profile.load(user.profile) if user else None
        last_model = next((m.model for m in reversed(msgs) if m.role == "assistant" and m.model), None)
        nonce = s.nonce
    if not key:
        raise HTTPException(400, "Set up the Anthropic integration first.")
    try:
        model = _pick_model(body.model or last_model, ctx, default_model)
        answer, notes = followup.ask(key, model, ctx, history, body.question, nonce, raw, prof)
    except llm.LLMError as e:
        raise HTTPException(400, str(e)) from e
    with session_scope() as db:
        s = _own(db, user_id, session_id)
        _save_answer(db, s, user_id, body.question, answer)
        db.flush()
        return {**_full(db, s), "notes": notes}


@router.get("")
def list_sessions(db: Session = Depends(get_db), user: User = Depends(current_user)):
    counts = dict(db.execute(
        select(FollowupMessage.session_id, func.count()).join(FollowupSession)
        .where(FollowupSession.user_id == user.id).group_by(FollowupMessage.session_id)
    ).all())
    rows = db.scalars(select(FollowupSession).where(FollowupSession.user_id == user.id)
                      .order_by(FollowupSession.updated_at.desc(), FollowupSession.id.desc()).limit(200))
    return {"sessions": [_summary(s, counts.get(s.id, 0)) for s in rows]}


@router.get("/{session_id}")
def get_session(session_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _full(db, _own(db, user.id, session_id))


@router.post("")
async def start_session(body: StartBody, user: User = Depends(current_user)):
    return await asyncio.to_thread(_start, user.id, body)


@router.post("/{session_id}/messages")
async def ask(session_id: int, body: AskBody, user: User = Depends(current_user)):
    return await asyncio.to_thread(_ask, user.id, session_id, body)


@router.delete("/{session_id}")
def delete_session(session_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    db.delete(_own(db, user.id, session_id))
    return {"ok": True}
