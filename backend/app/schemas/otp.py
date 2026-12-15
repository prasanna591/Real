"""OTP verification schemas."""

from pydantic import BaseModel, Field, field_validator

import re

_PHONE_RE = re.compile(r"^\+?[0-9]{7,15}$")
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


class OtpSendRequest(BaseModel):
    contact: str = Field(min_length=1, max_length=120)
    purpose: str = Field(default="login", pattern=r"^(login|reset)$")

    @field_validator("contact")
    @classmethod
    def validate_contact(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Contact is required")
        is_phone = bool(_PHONE_RE.match(v))
        is_email = bool(_EMAIL_RE.match(v))
        if not is_phone and not is_email:
            raise ValueError("Contact must be a phone number or email address")
        return v


class OtpSendResponse(BaseModel):
    contact: str
    purpose: str
    expires_in_minutes: int


class OtpVerifyRequest(BaseModel):
    contact: str
    code: str = Field(min_length=4, max_length=10)
    purpose: str = Field(default="login", pattern=r"^(login|reset)$")


class OtpVerifyResponse(BaseModel):
    success: bool
    message: str
    user_id: int | None = None
    is_new_user: bool = False
    access_token: str | None = None
    user: dict | None = None
