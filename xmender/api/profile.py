"""The signed-in user's profile: personal details for agent steps
(services/profile.py)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..services import profile
from .deps import current_user

router = APIRouter(prefix="/api/me/profile", tags=["profile"])


class FirstName(BaseModel):
    name: str = Field("", max_length=500)
    primary: bool = False
    hidden: bool = False


class Phone(BaseModel):
    country: str | None = Field(None, max_length=8)
    input: str = Field("", max_length=500)


class Address(BaseModel):
    line1: str = Field("", max_length=1000)
    line2: str = Field("", max_length=1000)
    postal_code: str = Field("", max_length=1000)
    city: str = Field("", max_length=1000)
    region: str = Field("", max_length=1000)
    country: str | None = Field(None, max_length=8)


class ProfileBody(BaseModel):
    first_names: list[FirstName] = Field(default_factory=list, max_length=50)
    last_name: str = Field("", max_length=1000)
    birthday: str = Field("", max_length=100)
    phone: Phone = Field(default_factory=Phone)
    address: Address = Field(default_factory=Address)
    nicknames: str = Field("", max_length=10000)


@router.get("")
def get_profile(user: User = Depends(current_user)):
    return {"profile": profile.load_data(user.profile), "countries": profile.countries()}


@router.put("")
def put_profile(body: ProfileBody, db: Session = Depends(get_db), user: User = Depends(current_user)):
    """Replaces the whole profile; an empty body clears it."""
    try:
        data = profile.validate(body.model_dump())
    except profile.ProfileError as e:
        raise HTTPException(400, str(e)) from e
    user.profile = profile.dump(data)
    return {"profile": data}
