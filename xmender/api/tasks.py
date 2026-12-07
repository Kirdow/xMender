"""Tasks: ordered step chains run on each new email."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, replace
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db, session_scope
from ..masking import mask_email
from ..models import Integration, Task, User, as_utc
from ..services import chains, gmail, llm, pipeline, prompt_help, signals, usage
from ..services.accounts import anthropic_key, discord_ids, http_ids
from .deps import require

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


class TaskBody(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    gmail_integration_id: int
    enabled: bool = True
    steps: list[dict[str, Any]]
    # {"task_id": int, "status": [...]} to run only after another task.
    depends_on: dict[str, Any] | None = None
    # Edits only: {old step name: new name}, rewritten in chained tasks.
    renames: dict[str, Any] | None = None
    # Edits only: save even if chained tasks break; they are paused instead.
    force: bool = False


def _task_dict(t: Task) -> dict[str, Any]:
    return {
        "id": t.id,
        "name": t.name,
        "enabled": t.enabled,
        "gmail_integration_id": t.gmail_integration_id,
        "steps": t.steps,
        "broken": t.broken,
        "depends_on": (
            {"task_id": t.depends_on_id, "status": t.depends_on_status or chains.DEFAULT_STATUSES}
            if t.depends_on_id else None
        ),
        "updated_at": as_utc(t.updated_at).isoformat() if t.updated_at else None,
    }


@router.get("/meta")
def meta(db: Session = Depends(get_db), user: User = Depends(require("tasks"))):
    rows = db.scalars(
        select(Integration).where(Integration.user_id == user.id, Integration.kind.in_(("gmail", "discord", "http")))
    )
    gm, dc, hp = [], [], []
    for r in rows:
        {"gmail": gm, "discord": dc, "http": hp}[r.kind].append(
            {"id": r.id, "name": r.name, **({"email": mask_email(r.config.get("email"))} if r.kind == "gmail" else {})}
        )
    return {
        "step_types": pipeline.step_types_meta(),
        "gmail": gm,
        "discord": dc,
        "http": hp,
        "has_anthropic": anthropic_key(db, user.id) is not None,
        "default_model": user.default_model,
        "bulk_kinds": [{"key": k, "label": v} for k, v in signals.BULK_KINDS.items()],
        "gmail_categories": list(gmail.CATEGORIES),
        "phishing_kinds": [{"key": k, "label": v} for k, v in signals.PHISHING_KINDS.items()],
        "chain_statuses": [{"key": k, "label": v} for k, v in chains.STATUS_LABELS.items()],
    }


@router.get("")
def list_tasks(db: Session = Depends(get_db), user: User = Depends(require("tasks"))):
    tasks = db.scalars(select(Task).where(Task.user_id == user.id).order_by(Task.id))
    return {"tasks": [_task_dict(t) for t in tasks]}


@dataclass
class _Dependent:
    node: chains.Node
    steps: list[dict[str, Any]]
    inbox_id: int
    error: str | None


@dataclass
class _Valid:
    steps: list[dict[str, Any]]
    parent_id: int | None
    statuses: list[str] | None
    dependents: list[_Dependent]


async def _validated(db: Session, user: User, body: TaskBody, task_id: int | None = None) -> _Valid:
    integ = db.get(Integration, body.gmail_integration_id)
    if integ is None or integ.user_id != user.id or integ.kind != "gmail":
        raise HTTPException(400, "Pick a Gmail inbox for this task.")
    model_ids: set[str] | None = None
    key = anthropic_key(db, user.id)
    if key:
        try:
            model_ids = {m.id for m in await asyncio.to_thread(llm.list_models, key)}
        except llm.LLMError:
            model_ids = None
    nodes = {t.id: chains.node(t) for t in db.scalars(select(Task).where(Task.user_id == user.id))}
    dids, hids = discord_ids(db, user.id), http_ids(db, user.id)
    try:
        parent_id, statuses = chains.validate(body.depends_on, task_id, body.gmail_integration_id, nodes)
        steps = pipeline.validate_steps(
            body.steps, discord_ids=dids, model_ids=model_ids, http_ids=hids,
            inherited=chains.inherited_outputs(parent_id, nodes),
        )
    except pipeline.StepConfigError as e:
        raise HTTPException(400, str(e)) from e
    dependents: list[_Dependent] = []
    if task_id is not None:
        dependents = _plan_dependents(nodes, chains.Node(
            id=task_id, name=body.name.strip(), inbox_id=body.gmail_integration_id, steps=steps,
            parent_id=parent_id, statuses=statuses or chains.DEFAULT_STATUSES,
        ), chains.rename_map(body.renames), dids, hids)
        newly = [d for d in dependents if d.error and not d.node.broken]
        if newly and not body.force:
            raise HTTPException(409, {
                "message": "This change breaks tasks that run after this one.",
                "broken": [{"id": d.node.id, "name": d.node.name, "error": d.error} for d in newly],
            })
    agent_steps = pipeline.llm_steps(steps)
    if agent_steps and not key:
        raise HTTPException(400, "Agent steps need the Anthropic integration set up first.")
    if not user.default_model and any(not s["config"].get("model") for s in agent_steps):
        raise HTTPException(400, "Pick a model for each agent step, or set a default model in Settings.")
    return _Valid(steps, parent_id, statuses, dependents)


def _plan_dependents(
    nodes: dict[int, chains.Node], new: chains.Node, renames: dict[str, str],
    dids: set[int], hids: set[int],
) -> list[_Dependent]:
    """How every task chained after `new` follows the edit: renamed step
    references are rewritten, the inbox moves along, and whatever still
    fails validation is reported."""
    nodes = {**nodes, new.id: new}
    out: list[_Dependent] = []
    for child in chains.descendants(new.id, nodes):
        steps = chains.apply_renames(child.steps, renames)
        nodes[child.id] = replace(child, steps=steps, inbox_id=new.inbox_id)
        try:
            pipeline.validate_steps(
                steps, discord_ids=dids, model_ids=None, http_ids=hids,
                inherited=chains.inherited_outputs(child.parent_id, nodes),
            )
            error = None
        except pipeline.StepConfigError as e:
            error = str(e)
        out.append(_Dependent(child, steps, new.inbox_id, error))
    return out


def _apply_dependents(db: Session, deps: list[_Dependent]) -> dict[str, list[str]]:
    updated, paused, fixed = [], [], []
    for d in deps:
        t = db.get(Task, d.node.id)
        if t is None:
            continue
        if d.steps != d.node.steps or d.inbox_id != d.node.inbox_id:
            t.steps = d.steps
            t.gmail_integration_id = d.inbox_id
            updated.append(t.name)
        if d.error and not t.broken:
            paused.append(t.name)
        elif not d.error and t.broken:
            fixed.append(t.name)
        t.broken = d.error
    return {"updated": updated, "paused": paused, "fixed": fixed}


@router.post("")
async def create_task(body: TaskBody, db: Session = Depends(get_db), user: User = Depends(require("tasks"))):
    v = await _validated(db, user, body)
    task = Task(
        user_id=user.id,
        gmail_integration_id=body.gmail_integration_id,
        name=body.name.strip(),
        enabled=body.enabled,
        steps=v.steps,
        depends_on_id=v.parent_id,
        depends_on_status=v.statuses,
    )
    db.add(task)
    db.flush()
    return {"task": _task_dict(task)}


def _owned(db: Session, user: User, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None or task.user_id != user.id:
        raise HTTPException(404, "Task not found.")
    return task


@router.put("/{task_id}")
async def update_task(task_id: int, body: TaskBody, db: Session = Depends(get_db), user: User = Depends(require("tasks"))):
    task = _owned(db, user, task_id)
    v = await _validated(db, user, body, task.id)
    task.name = body.name.strip()
    task.gmail_integration_id = body.gmail_integration_id
    task.enabled = body.enabled
    task.steps = v.steps
    task.depends_on_id = v.parent_id
    task.depends_on_status = v.statuses
    task.broken = None
    chain = _apply_dependents(db, v.dependents)
    db.flush()
    return {"task": _task_dict(task), "chain": chain}


@router.delete("/{task_id}")
def delete_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(require("tasks"))):
    task = _owned(db, user, task_id)
    child = db.scalars(select(Task).where(Task.depends_on_id == task.id).limit(1)).first()
    if child is not None:
        raise HTTPException(409, f"“{child.name}” runs after this task. Change or delete it first.")
    db.delete(task)
    return {"ok": True}


class PromptHelpBody(BaseModel):
    step_type: str = Field(max_length=32)
    # The step's config as currently edited (the task may be unsaved).
    config: dict[str, Any] = Field(default_factory=dict)
    task_id: int | None = None
    task_name: str = Field("", max_length=128)
    # Step types and names of the whole task, for context; `index` is this step.
    steps: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    index: int = Field(0, ge=0)
    original: str = Field("", max_length=16000)
    draft: str | None = Field(None, max_length=16000)
    earlier: list[str] = Field(default_factory=list, max_length=50)
    request: str = Field(min_length=1, max_length=prompt_help.REQUEST_CHAR_LIMIT)
    model: str | None = Field(None, max_length=128)


def _prompt_help(user_id: int, body: PromptHelpBody) -> dict[str, Any]:
    if not prompt_help.supported(body.step_type):
        raise HTTPException(400, "The prompt helper works only on AI steps with instructions.")
    with session_scope() as db:
        user = db.get(User, user_id)
        key = anthropic_key(db, user_id)
        default_model = user.default_model if user else None
        task_id = None
        if body.task_id is not None:
            t = db.get(Task, body.task_id)
            task_id = t.id if t is not None and t.user_id == user_id else None
    if not key:
        raise HTTPException(400, "Set up the Anthropic integration first.")
    model = (body.model or "").strip() or default_model
    if not model:
        raise HTTPException(400, "Pick a model: Settings has no default model.")
    steps = [{"type": s.get("type"), "name": s.get("name")} for s in body.steps if isinstance(s, dict)]
    earlier = [str(r)[: prompt_help.REQUEST_CHAR_LIMIT] for r in body.earlier]
    try:
        p = prompt_help.propose(
            key, model, body.step_type, body.config, body.task_name, steps, body.index,
            body.original, body.draft, earlier, body.request,
        )
    except (llm.LLMError, prompt_help.PromptHelpError) as e:
        raise HTTPException(400, str(e)) from e
    with session_scope() as db:
        usage.record(db, user_id, (("prompt_help", a) for a in p.usage), task_id=task_id,
                     task_name=f"Prompt helper · {body.task_name.strip() or 'new task'}"[:128])
    costs = [a.cost_nanos() for a in p.usage]
    return {
        "instructions": p.instructions, "notes": p.notes, "model": p.model,
        "limit": prompt_help.STEP_INFO[body.step_type]["limit"], "too_long": p.too_long,
        "usage": {
            "input_tokens": sum(a.tokens.prompt for a in p.usage),
            "output_tokens": sum(a.tokens.output for a in p.usage),
            "cost_nanousd": None if None in costs else sum(costs),
        } if p.usage else None,
    }


@router.post("/prompt-help")
async def prompt_helper(body: PromptHelpBody, user: User = Depends(require("tasks"))):
    return await asyncio.to_thread(_prompt_help, user.id, body)
