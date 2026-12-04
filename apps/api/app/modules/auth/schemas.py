import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class EmailRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    purpose: Literal["login"] = "login"

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Enter a valid email address.")
        return value


class VerifyCodeRequest(EmailRequest):
    otp: str = Field(pattern=r"^\d{6}$")


class AuthUser(BaseModel):
    id: str
    email: str
