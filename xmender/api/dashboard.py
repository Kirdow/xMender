"""Activity feed, manual refresh, model list and personal settings."""

from __future__ import annotations

import asyncio

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..masking import mask_email
from ..models import (
    DashboardPost, Email, FollowupSession, Integration, TaskRun, User, as_utc, utcnow,
)
from ..services import followup, llm, timewindow, usage
from ..services.steps import REGISTRY
from ..services.accounts import anthropic_key
from ..services.poller import poller
from .deps import current_user, user_dict

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/status")
def status(db: Session = Depends(get_db), user: User = Depends(current_user)):
    rows = db.scalars(
        select(Integration).where(Integration.user_id == user.id, Integration.kind == "gmail")
    )
    return {
        "poll_interval_minutes": get_settings().poll_interval_minutes,
        "inboxes": [
            {
                "id": r.id,
                "name": r.name,
                "email": mask_email(r.config.get("email")),
                "last_polled_at": (r.state or {}).get("last_polled_at"),
                "last_error": (r.state or {}).get("last_error"),
                "pending": (r.state or {}).get("pending", 0),
            }
            for r in rows
        ],
    }


def _notable(log: list | None) -> bool:
    """True if the run reached an agent step (any LLM step) or ran an action."""
    for s in log or []:
        d = REGISTRY.get(s.get("type"))
        if d and s.get("outcome") != "skip" and (d.uses_llm or d.group in ("agent", "action")):
            return True
    return False


@router.get("/emails")
def emails(
    limit: int = Query(50, ge=1, le=200),
    before_id: int | None = None,
    category: Literal["primary", "promotions", "social", "updates", "forums"] | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    q = select(Email).where(Email.user_id == user.id)
    if category == "primary":  # unknown category (older mail, no Gmail tabs) counts as Primary
        q = q.where(or_(Email.category == "primary", Email.category.is_(None)))
    elif category:
        q = q.where(Email.category == category)
    if before_id:
        q = q.where(Email.id < before_id)
    rows = list(db.scalars(q.order_by(Email.id.desc()).limit(limit)))
    return {"emails": _email_dicts(db, user, rows)}


@router.get("/emails/{email_id}")
def email_one(email_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """One email with its runs, for links to mail outside the loaded Inbox list."""
    e = db.get(Email, email_id)
    if e is None or e.user_id != user.id:
        raise HTTPException(404, "That email no longer exists.")
    return {"email": _email_dicts(db, user, [e])[0]}


def _email_dicts(db: Session, user: User, rows: list[Email]) -> list[dict]:
    runs: dict[int, list] = {}
    if rows:
        run_rows = list(db.scalars(
            select(TaskRun).where(TaskRun.email_id.in_([e.id for e in rows])).order_by(TaskRun.id)
        ))
        # Follow-up sessions per run: {run id: [{id, step}]}, newest first.
        sessions: dict[int, list] = {}
        if run_rows:
            for s in db.scalars(
                select(FollowupSession).where(
                    FollowupSession.user_id == user.id,
                    FollowupSession.task_run_id.in_([r.id for r in run_rows]),
                ).order_by(FollowupSession.updated_at.desc())
            ):
                sessions.setdefault(s.task_run_id, []).append({"id": s.id, "step": s.step})
        for r in run_rows:
            runs.setdefault(r.email_id, []).append(
                {"id": r.id, "task_id": r.task_id, "task_name": r.task_name, "status": r.status,
                 "notable": _notable(r.log), "log": r.log,
                 # Steps that take follow-up questions, and sessions already started.
                 "ask_steps": [s["step"] for s in r.log or [] if followup.can_follow_up(s)],
                 "sessions": sessions.get(r.id, [])}
            )
    return [
        {
            "id": e.id,
            "integration_id": e.integration_id,
            "sender": e.sender,
            "subject": e.subject,
            "snippet": e.snippet,
            "category": e.category or "primary",
            "sent_at": as_utc(e.sent_at).isoformat() if e.sent_at else None,
            "created_at": as_utc(e.created_at).isoformat() if e.created_at else None,
            "runs": runs.get(e.id, []),
        }
        for e in rows
    ]


@router.get("/posts")
def posts(
    limit: int = Query(20, ge=1, le=100),
    before_id: int | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Dashboard posts written by dashboard action steps, newest first."""
    q = select(DashboardPost, Email).join(Email, Email.id == DashboardPost.email_id).where(
        DashboardPost.user_id == user.id
    )
    if before_id:
        q = q.where(DashboardPost.id < before_id)
    rows = db.execute(q.order_by(DashboardPost.id.desc()).limit(limit + 1)).all()
    return {
        "posts": [
            {
                "id": p.id,
                "task_id": p.task_id,
                "task_name": p.task_name,
                "title": p.title,
                "body": p.body,
                "created_at": as_utc(p.created_at).isoformat() if p.created_at else None,
                "email": {"id": e.id, "subject": e.subject, "sender": e.sender,
                          "category": e.category or "primary"},
            }
            for p, e in rows[:limit]
        ],
        "more": len(rows) > limit,
    }


@router.delete("/posts/{post_id}")
def delete_post(post_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    p = db.get(DashboardPost, post_id)
    if p is None or p.user_id != user.id:
        raise HTTPException(404, "That post no longer exists.")
    db.delete(p)
    return {"ok": True}


@router.post("/poll")
async def poll_now(user: User = Depends(current_user)):
    results = await poller.poll_user(user.id)
    return {"results": results}


@router.get("/llm/models")
async def models(refresh: bool = False, db: Session = Depends(get_db), user: User = Depends(current_user)):
    key = anthropic_key(db, user.id)
    if not key:
        return {"models": [], "default_model": user.default_model, "error": "Set up the Anthropic integration first."}
    try:
        items = await asyncio.to_thread(llm.list_models, key, refresh=refresh)
    except llm.LLMError as e:
        return {"models": [], "default_model": user.default_model, "error": str(e)}
    return {
        "models": [{"id": m.id, "display_name": m.display_name} for m in items],
        "default_model": user.default_model,
    }


class MySettings(BaseModel):
    default_model: str | None = None
    timezone: str | None = Field(None, max_length=64)


@router.put("/me/settings")
async def put_my_settings(body: MySettings, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Updates only the fields present in the body."""
    sent = body.model_fields_set
    if "default_model" in sent:
        model = (body.default_model or "").strip() or None
        if model:
            key = anthropic_key(db, user.id)
            if not key:
                raise HTTPException(400, "Set up the Anthropic integration first.")
            try:
                ids = {m.id for m in await asyncio.to_thread(llm.list_models, key)}
            except llm.LLMError as e:
                raise HTTPException(400, str(e)) from e
            if model not in ids:
                raise HTTPException(400, f"Model `{model}` is not offered by the provider.")
        user.default_model = model
    if "timezone" in sent:
        zone = (body.timezone or "").strip() or None
        if zone and not timewindow.valid_zone(zone):
            raise HTTPException(400, f"Unknown time zone `{zone}`.")
        user.timezone = zone
    return {"user": user_dict(user)}


@router.get("/usage")
def api_usage(
    period: Literal["today", "7d", "30d", "month", "all"] = "30d",
    tz: str | None = Query(None, max_length=64),
    scope: Literal["me", "all"] = "me",
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
):
    """Anthropic token usage and cost, from the usage each call reports."""
    if scope == "all" and not user.has_admin():
        raise HTTPException(403, "Only admins can see usage for all users.")
    zone = usage.resolve_tz(tz)
    since = usage.period_start(period, utcnow(), zone)
    data = usage.summarize(db, None if scope == "all" else user.id, since=since, tz=zone)
    return {**data, "period": period, "since": since.isoformat() if since else None, "scope": scope}
