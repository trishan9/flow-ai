from __future__ import annotations

import logging

import resend

from app.core.config import settings

logger = logging.getLogger(__name__)


def _send(to: str, subject: str, html: str) -> None:
    if settings.resend_api_key:
        resend.api_key = settings.resend_api_key
        try:
            resend.Emails.send(
                {
                    "from": f"FlowAI <{settings.email_from}>",
                    "to": [to],
                    "subject": subject,
                    "html": html,
                }
            )
            logger.info("Email sent → %s  subject=%r", to, subject)
        except Exception as exc:
            # Log but never crash the endpoint - the token is already stored
            # in the DB so the user can still use the OTP flow.
            logger.error(
                "Email delivery failed (to=%s subject=%r): %s\n"
                "Hint: set EMAIL_FROM=onboarding@resend.dev in .env to use "
                "Resend's sandbox sender (no domain verification required).",
                to, subject, exc,
            )
    else:
        logger.info(
            "\n%s\nDEV EMAIL → %s\nSubject: %s\n%s\n[HTML body not shown - check reset_url/otp in caller]\n",
            "=" * 60,
            to,
            subject,
            "=" * 60,
        )


def _base_template(inner_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FlowAI</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#f5f7f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
         style="background-color:#f5f7f6;padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- Logo -->
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:24px;">
          <tr>
            <td align="center">
              <div style="display:inline-flex;align-items:center;gap:10px;">
                <div style="width:36px;height:36px;border-radius:8px;
                            background:linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9);
                            display:inline-flex;align-items:center;justify-content:center;
                            font-size:20px;font-weight:800;color:#ffffff;line-height:36px;
                            text-align:center;">F</div>
                <span style="font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.5px;">FlowAI</span>
              </div>
            </td>
          </tr>
        </table>

        <!-- Card -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
               style="max-width:520px;background:#ffffff;border-radius:16px;
                      box-shadow:0 1px 3px rgba(0,0,0,.08),0 4px 16px rgba(0,0,0,.06);
                      overflow:hidden;">
          <!-- Green accent bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#16a34a,#14b8a6,#0ea5e9);"></td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              {inner_html}
            </td>
          </tr>
        </table>

        <!-- Footer -->
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
          <tr>
            <td align="center" style="font-size:12px;color:#9ca3af;line-height:1.6;">
              &copy; 2025 FlowAI. All rights reserved.<br />
              If you didn&apos;t request this email, you can safely ignore it.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_welcome_email(to: str, name: str, verify_url: str) -> None:
    display_name = name or "there"
    inner = f"""
      <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#111827;">
        Welcome to FlowAI! 🎉
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
        Hi {display_name}, thanks for signing up. Please verify your email address
        to unlock all features.
      </p>

      <!-- CTA button -->
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:28px;">
        <tr>
          <td style="border-radius:10px;
                     background:linear-gradient(135deg,#16a34a,#14b8a6);
                     text-align:center;">
            <a href="{verify_url}"
               style="display:inline-block;padding:14px 32px;font-size:15px;
                      font-weight:600;color:#ffffff;text-decoration:none;
                      border-radius:10px;letter-spacing:0.1px;">
              Verify Email Address
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:0 0 8px;font-size:13px;color:#9ca3af;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin:0;font-size:12px;color:#6b7280;word-break:break-all;">
        <a href="{verify_url}" style="color:#15803d;text-decoration:none;">{verify_url}</a>
      </p>

      <hr style="border:none;border-top:1px solid #f3f4f6;margin:28px 0;" />

      <p style="margin:0;font-size:13px;color:#9ca3af;line-height:1.6;">
        This link will expire in <strong>24 hours</strong>.
      </p>
    """
    logger.info("Sending welcome email to %s (verify_url=%s)", to, verify_url)
    _send(to, "Verify your FlowAI email", _base_template(inner))


def send_workspace_invite_email(
    to: str, workspace_name: str, inviter: str, join_url: str, invite_code: str,
    temp_password: str | None = None,
) -> None:
    creds_block = ""
    if temp_password:
        creds_block = f"""
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
             style="margin:0 0 24px;">
        <tr>
          <td style="background:#ecfdf3;border-radius:12px;padding:18px 20px;">
            <p style="margin:0 0 6px;font-size:12px;font-weight:600;color:#15803d;
                      letter-spacing:1px;text-transform:uppercase;">Your new account</p>
            <p style="margin:0;font-size:14px;color:#374151;">Email: <strong>{to}</strong></p>
            <p style="margin:4px 0 0;font-size:14px;color:#374151;">
              Temporary password: <strong style="font-family:'Courier New',monospace;">{temp_password}</strong>
            </p>
            <p style="margin:8px 0 0;font-size:12px;color:#6b7280;">
              We created an account for you. Please sign in and change this password.
            </p>
          </td>
        </tr>
      </table>"""
    inner = f"""
      <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#111827;">
        You've been invited to {workspace_name}
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
        {inviter} invited you to collaborate on the <strong>{workspace_name}</strong>
        workspace in FlowAI.
      </p>
      {creds_block}
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 24px;">
        <tr>
          <td style="border-radius:10px;background:linear-gradient(135deg,#16a34a,#14b8a6);text-align:center;">
            <a href="{join_url}" style="display:inline-block;padding:14px 32px;font-size:15px;
               font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">
              Accept invitation
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 8px;font-size:13px;color:#9ca3af;">
        Or join with this invite code inside FlowAI:
      </p>
      <p style="margin:0 0 16px;font-size:22px;font-weight:700;color:#15803d;
                letter-spacing:4px;font-family:'Courier New',monospace;">{invite_code}</p>
      <p style="margin:0;font-size:12px;color:#6b7280;word-break:break-all;">
        <a href="{join_url}" style="color:#15803d;text-decoration:none;">{join_url}</a>
      </p>
    """
    logger.info("Sending workspace invite to %s (join_url=%s)", to, join_url)
    _send(to, f"You've been invited to {workspace_name} on FlowAI", _base_template(inner))


def send_reset_password_email(to: str, name: str, otp: str, reset_url: str) -> None:
    display_name = name or "there"
    inner = f"""
      <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#111827;">
        Reset your password
      </h1>
      <p style="margin:0 0 24px;font-size:15px;color:#6b7280;line-height:1.6;">
        Hi {display_name}, we received a request to reset your FlowAI password.
        Use the one-time code below or click the button.
      </p>

      <!-- OTP display -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
             style="margin-bottom:24px;">
        <tr>
          <td style="background:#ecfdf3;border-radius:12px;padding:20px;text-align:center;">
            <p style="margin:0 0 6px;font-size:12px;font-weight:600;
                      color:#15803d;letter-spacing:1px;text-transform:uppercase;">
              One-Time Code
            </p>
            <p style="margin:0;font-size:36px;font-weight:700;color:#15803d;
                      letter-spacing:8px;font-family:'Courier New',Courier,monospace;">
              {otp}
            </p>
            <p style="margin:6px 0 0;font-size:12px;color:#6b7280;">
              Expires in 1 hour
            </p>
          </td>
        </tr>
      </table>

      <p style="margin:0 0 16px;font-size:14px;color:#6b7280;text-align:center;">
        - or -
      </p>

      <!-- CTA button -->
      <table role="presentation" cellspacing="0" cellpadding="0" border="0"
             style="margin:0 auto 28px;">
        <tr>
          <td style="border-radius:10px;
                     background:linear-gradient(135deg,#16a34a,#14b8a6);
                     text-align:center;">
            <a href="{reset_url}"
               style="display:inline-block;padding:14px 32px;font-size:15px;
                      font-weight:600;color:#ffffff;text-decoration:none;
                      border-radius:10px;letter-spacing:0.1px;">
              Reset Password
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:0 0 8px;font-size:13px;color:#9ca3af;">
        Or copy and paste this link into your browser:
      </p>
      <p style="margin:0 0 20px;font-size:12px;color:#6b7280;word-break:break-all;">
        <a href="{reset_url}" style="color:#15803d;text-decoration:none;">{reset_url}</a>
      </p>

      <hr style="border:none;border-top:1px solid #f3f4f6;margin:0 0 20px;" />

      <p style="margin:0;font-size:13px;color:#9ca3af;line-height:1.6;">
        If you didn&apos;t request a password reset, please ignore this email.
        Your password will remain unchanged.
      </p>
    """
    logger.info("Sending password reset email to %s (otp=%s, reset_url=%s)", to, otp, reset_url)
    _send(to, "Reset your FlowAI password", _base_template(inner))


def send_invoice_email(
    *,
    to: str,
    number: str,
    client_name: str,
    total: float,
    currency: str,
    due_date: str | None = None,
    message: str | None = None,
    from_name: str = "FlowAI",
) -> None:
    """Email a client their invoice. Uses the same delivery path as auth mail, so
    it logs (never raises) when RESEND_API_KEY isn't set."""
    amount = f"Rs. {total:,.2f}" if currency == "NPR" else f"${total:,.2f}"
    due_line = (
        f'<p style="margin:0 0 18px;color:#6a7570;font-size:14px">Payment is due by <b style="color:#0b1410">{due_date}</b>.</p>'
        if due_date else ""
    )
    note = (
        f'<div style="margin:0 0 20px;padding:14px 16px;background:#f8faf9;border-radius:10px;'
        f'color:#2f3a34;font-size:14px;line-height:1.55">{message}</div>'
        if message else ""
    )
    inner = f"""
      <h1 style="margin:0 0 6px;font-size:22px;color:#0b1410">Invoice {number}</h1>
      <p style="margin:0 0 18px;color:#6a7570;font-size:14px">Hi {client_name}, here's your invoice from {from_name}.</p>
      {note}
      <div style="margin:0 0 20px;padding:18px;border:1px solid #e1e8e4;border-radius:12px">
        <div style="color:#6a7570;font-size:12px;text-transform:uppercase;letter-spacing:.05em">Amount due</div>
        <div style="font-size:30px;font-weight:700;color:#0b1410;margin-top:4px">{amount}</div>
      </div>
      {due_line}
      <p style="margin:0;color:#99a39d;font-size:12.5px">Reply to this email with any questions about this invoice.</p>
    """
    _send(to, f"Invoice {number} from {from_name} - {amount}", _base_template(inner))


def send_timesheet_email(
    *,
    to: str,
    workspace: str,
    period_label: str,
    total_hours: float,
    amount: float,
    message: str | None = None,
    subject: str | None = None,
) -> None:
    """Email a timesheet summary to a client (same delivery path as invoices)."""
    note = (
        f'<div style="margin:0 0 20px;padding:14px 16px;background:#f8faf9;border-radius:10px;'
        f'color:#2f3a34;font-size:14px;line-height:1.55">{message}</div>'
        if message else ""
    )
    billed = (
        f'<div style="margin-top:10px;color:#6a7570;font-size:13px">Billable total '
        f'<b style="color:#0b1410">${amount:,.2f}</b></div>'
        if amount else ""
    )
    inner = f"""
      <h1 style="margin:0 0 6px;font-size:22px;color:#0b1410">Timesheet</h1>
      <p style="margin:0 0 18px;color:#6a7570;font-size:14px">{workspace}{' - ' + period_label if period_label else ''}</p>
      {note}
      <div style="margin:0 0 20px;padding:18px;border:1px solid #e1e8e4;border-radius:12px">
        <div style="color:#6a7570;font-size:12px;text-transform:uppercase;letter-spacing:.05em">Hours logged</div>
        <div style="font-size:30px;font-weight:700;color:#0b1410;margin-top:4px">{total_hours:,.2f} h</div>
        {billed}
      </div>
      <p style="margin:0;color:#99a39d;font-size:12.5px">The detailed timesheet PDF is attached or shared separately.</p>
    """
    _send(to, subject or f"Timesheet - {workspace}{' - ' + period_label if period_label else ''}", _base_template(inner))


def send_raw_email(*, to: str, subject: str, html: str) -> None:
    """Deliver caller-rendered HTML (the email-template composer).

    Unlike `_send`, a provider error is RAISED so the caller can record a
    `failed` row in the sent log - silently swallowing it would make the log lie.
    With no RESEND_API_KEY this logs and returns, so dev still works end to end.
    """
    if not settings.resend_api_key:
        logger.info("DEV EMAIL -> %s | subject=%r (no RESEND_API_KEY; not delivered)", to, subject)
        return
    resend.api_key = settings.resend_api_key
    resend.Emails.send({
        "from": f"FlowAI <{settings.email_from}>",
        "to": [to],
        "subject": subject,
        "html": html,
    })
    logger.info("Email sent -> %s subject=%r", to, subject)
