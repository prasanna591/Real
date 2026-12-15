"""OTP (one-time password) model for customer phone/email verification."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import DateTime, String, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class OtpCode(Base):
    """A time-limited verification code sent to a customer's phone or email.

    Used for passwordless sign-in and account recovery. One active code per
    (contact, purpose) at a time; codes expire after `ttl_minutes`.
    """

    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(primary_key=True)
    contact: Mapped[str] = mapped_column(String(120), index=True)  # phone or email
    purpose: Mapped[str] = mapped_column(String(30), default="login")  # login | reset
    code: Mapped[str] = mapped_column(String(10))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=False))
    consumed: Mapped[bool] = mapped_column(default=False, server_default="0")

    __table_args__ = (
        Index("ix_otp_codes_contact_purpose", "contact", "purpose"),
    )

    def is_expired(self) -> bool:
        return self.expires_at < datetime.now(timezone.utc).replace(tzinfo=None)
