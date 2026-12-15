"""Email service.

Supports multiple backends selected by `EMAIL_BACKEND`:

- `console` (default/dev): logs emails to stdout — no external account needed.
- `smtp`: real SMTP delivery (configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`, `SMTP_FROM`).
- `ses`: AWS SES (configure `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
  `AWS_REGION`) — for production.

All functions are fire-and-forget safe: failures are logged, never raised.
"""

import logging
import smtplib
from email.message import EmailMessage
from typing import Optional

from app.core.config import get_settings

settings = get_settings()
logger = logging.getLogger("proptech.email")


def _render_otp_email(code: str, ttl_minutes: int) -> str:
    return f"""\
PropTech — Your verification code

Your one-time password (OTP) is: {code}

It expires in {ttl_minutes} minutes. Do not share this code with anyone.

If you did not request this code, you can safely ignore this email.

— PropTech Team
"""


def send_otp_email(to_email: str, code: str, ttl_minutes: int = 10) -> None:
    """Send an OTP verification email."""
    if not to_email:
        return
    subject = "Your PropTech verification code"
    body = _render_otp_email(code, ttl_minutes)
    _send(to_email, subject, body)


def send_welcome_email(to_email: str, name: str) -> None:
    """Send a welcome email after account creation."""
    if not to_email:
        return
    subject = "Welcome to PropTech"
    body = f"""\
Welcome to PropTech, {name}!

You can now browse properties, save your favourites, book site visits, and
post your own property — all from the PropTech mobile app.

Thanks for joining us.

— PropTech Team
"""
    _send(to_email, subject, body)


def send_enquiry_notification(
    builder_email: str,
    builder_name: str,
    buyer_name: str,
    buyer_phone: str,
    project_name: str,
    enquiry_id: int,
) -> None:
    """Notify a builder of a new customer enquiry."""
    if not builder_email:
        return
    subject = f"New enquiry for {project_name}"
    body = f"""\
Hi {builder_name},

You have a new enquiry for "{project_name}".

Buyer: {buyer_name}
Phone: {buyer_phone}
Enquiry ID: {enquiry_id}

Log in to the builder console to view details and respond.

— PropTech Team
"""
    _send(builder_email, subject, body)


def send_site_visit_notification(
    builder_email: str,
    builder_name: str,
    visitor_name: str,
    visitor_phone: str,
    project_name: str,
    scheduled_at: str,
    visit_id: int,
) -> None:
    """Notify a builder of a new site visit booking."""
    if not builder_email:
        return
    subject = f"New site visit booked for {project_name}"
    body = f"""\
Hi {builder_name},

A site visit has been booked for "{project_name}".

Visitor: {visitor_name}
Phone: {visitor_phone}
Scheduled at: {scheduled_at}
Visit ID: {visit_id}

Log in to the builder console to confirm or reschedule.

— PropTech Team
"""
    _send(builder_email, subject, body)


def _send(to_email: str, subject: str, body: str) -> None:
    backend = (settings.email_backend or "console").lower()
    try:
        if backend == "smtp":
            _send_smtp(to_email, subject, body)
        elif backend == "ses":
            _send_ses(to_email, subject, body)
        else:
            _send_console(to_email, subject, body)
    except Exception as exc:
        # Email must never block the user flow — log and move on.
        logger.warning("email_send_failed", to=to_email, subject=subject, error=str(exc))


def _send_console(to_email: str, subject: str, body: str) -> None:
    """Dev backend: log the email to stdout instead of delivering."""
    print("\n" + "=" * 60)
    print(f"EMAIL (console backend) — to: {to_email}")
    print(f"Subject: {subject}")
    print("-" * 60)
    print(body)
    print("=" * 60 + "\n")


def _send_smtp(to_email: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = settings.smtp_from or settings.app_name
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


def _send_ses(to_email: str, subject: str, body: str) -> None:
    import boto3

    client = boto3.client(
        "ses",
        region_name=settings.aws_region or "us-east-1",
        aws_access_key_id=settings.aws_access_key_id or None,
        aws_secret_access_key=settings.aws_secret_access_key or None,
    )
    client.send_email(
        Source=settings.smtp_from or settings.app_name,
        Destination={"ToAddresses": [to_email]},
        Message={"Subject": {"Data": subject}, "Body": {"Text": {"Data": body}}},
    )
