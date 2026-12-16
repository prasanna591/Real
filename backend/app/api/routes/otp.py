"""OTP verification routes for customer passwordless sign-in.

Endpoints:
- POST /api/v1/otp/send — generate + send a 6-digit code to phone/email
- POST /api/v1/otp/verify — verify code; create customer user if new (login purpose)

Rate-limited to prevent abuse. Codes are single-use and expire after 10 minutes.
"""

import logging
import random
import string
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import get_settings
from app.core.email import send_otp_email
from app.core.rate_limit import limiter
from app.core.security import create_access_token
from app.models import CustomerUser, OtpCode
from app.schemas import (
    CustomerUserRead,
    OtpSendRequest,
    OtpSendResponse,
    OtpVerifyRequest,
    OtpVerifyResponse,
)

router = APIRouter(prefix="/otp", tags=["auth"])

OTP_TTL_MINUTES = 10
OTP_CODE_LENGTH = 6
settings = get_settings()


def _generate_code() -> str:
    return "".join(random.choices(string.digits, k=OTP_CODE_LENGTH))


def _normalize_contact(contact: str) -> str:
    return contact.strip().lower()


@router.post("/send", response_model=OtpSendResponse, status_code=status.HTTP_200_OK)
@limiter.limit("5/hour")
def send_otp(request: Request, payload: OtpSendRequest, db: Session = Depends(get_db)):
    contact = _normalize_contact(payload.contact)

    # Expire any existing unconsumed codes for this contact+purpose so only one
    # active code exists at a time (prevents code accumulation / brute force).
    db.execute(
        update(OtpCode)
        .where(OtpCode.contact == contact, OtpCode.purpose == payload.purpose)
        .where(OtpCode.consumed == False)  # noqa: E712
        .values(consumed=True)
    )
    db.commit()

    code = _generate_code()
    expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(
        minutes=OTP_TTL_MINUTES
    )
    otp = OtpCode(contact=contact, purpose=payload.purpose, code=code, expires_at=expires_at)
    db.add(otp)
    db.commit()

    # Send via email backend (console by default). Phone SMS not wired yet —
    # for phone contacts the code is logged to console in dev mode.
    if "@" in contact:
        send_otp_email(contact, code, OTP_TTL_MINUTES)
    else:
        # Dev-only: phone OTPs are logged to console until an SMS provider is
        # configured. Production should integrate Twilio / MSG91 / etc.
        logging.getLogger("proptech.otp").info(
            "otp_code",
            contact=contact,
            purpose=payload.purpose,
            code=code,
            ttl_minutes=OTP_TTL_MINUTES,
        )

    return OtpSendResponse(
        contact=contact,
        purpose=payload.purpose,
        expires_in_minutes=OTP_TTL_MINUTES,
    )


@router.post("/verify", response_model=OtpVerifyResponse, status_code=status.HTTP_200_OK)
@limiter.limit("10/minute")
def verify_otp(request: Request, payload: OtpVerifyRequest, db: Session = Depends(get_db)):
    contact = _normalize_contact(payload.contact)

    otp = (
        db.scalars(
            select(OtpCode)
            .where(OtpCode.contact == contact, OtpCode.purpose == payload.purpose)
            .where(OtpCode.consumed == False)  # noqa: E712
            .order_by(OtpCode.expires_at.desc())
        )
        .first()
    )

    if not otp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No verification code found. Request a new one.")
    if otp.is_expired():
        otp.consumed = True
        db.commit()
        raise HTTPException(status.HTTP_410_GONE, "Code has expired. Request a new one.")
    if otp.code != payload.code:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect code.")

    # Mark consumed.
    otp.consumed = True
    db.commit()

    # Find or create customer user.
    user = db.scalar(select(CustomerUser).where(CustomerUser.phone == contact))
    is_new_user = False
    if not user and "@" in contact:
        # Email contact: match by email, else create.
        user = db.scalar(select(CustomerUser).where(CustomerUser.email == contact))
    if not user:
        is_new_user = True
        name = contact.split("@")[0] if "@" in contact else contact
        user = CustomerUser(
            name=name,
            phone=contact if not "@" in contact else None,
            email=contact if "@" in contact else "",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

        # Send welcome email.
        if user.email:
            from app.core.email import send_welcome_email

            send_welcome_email(user.email, user.name)

    token = create_access_token(str(user.id), "customer")
    return OtpVerifyResponse(
        success=True,
        message="Verified." if not is_new_user else "Account created and verified.",
        user_id=user.id,
        is_new_user=is_new_user,
        access_token=token,
        user=CustomerUserRead.model_validate(user).model_dump(),
    )


@router.get("/status")
def otp_status():
    return {"ttl_minutes": OTP_TTL_MINUTES, "code_length": OTP_CODE_LENGTH}
