from datetime import date

import re

from pydantic import BaseModel, Field, field_validator


class WeddingCreate(BaseModel):
    bride_name: str = Field(min_length=1, max_length=80)
    groom_name: str = Field(min_length=1, max_length=80)
    wedding_date: date
    location: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=500)

    @field_validator("bride_name", "groom_name", "location", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class PartnerInvitationCreate(BaseModel):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Enter a valid email address.")
        return value
