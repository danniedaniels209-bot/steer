"""TLS-only SMTP with public-IP pinning. Errors are stable codes, never upstream secrets."""
import asyncio
import ipaddress
import re
import smtplib
import socket
import ssl
from contextlib import suppress
from email.headerregistry import Address
from email.message import EmailMessage


class DeliveryFailure(Exception):
    def __init__(self, code, *, uncertain=False):
        super().__init__(code)
        self.code, self.uncertain = code, uncertain


def mailbox(value):
    value = str(value or "").strip()
    try:
        if not value or len(value) > 254 or not value.isascii() or re.search(r"[\x00-\x20\x7f]", value):
            raise ValueError
        parsed = Address(addr_spec=value)
        if not parsed.username or not parsed.domain or "." not in parsed.domain or parsed.addr_spec != value:
            raise ValueError
        return value
    except ValueError:
        raise DeliveryFailure("invalid_email_address") from None


def resolve_public(host, port):
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        addresses = list(dict.fromkeys(info[4][0] for info in infos))
        if not addresses or any(not ipaddress.ip_address(ip).is_global for ip in addresses):
            raise DeliveryFailure("smtp_host_not_public")
        return addresses[0]
    except (OSError, ValueError):
        raise DeliveryFailure("smtp_dns_failed") from None


class PinnedSMTP(smtplib.SMTP):
    def __init__(self, host, port, *, ip, context, implicit_tls):
        self.pinned_ip, self.tls_context, self.implicit_tls = ip, context, implicit_tls
        super().__init__(host, port, local_hostname="steer.invalid", timeout=15)

    def _get_socket(self, host, port, timeout):
        raw = socket.create_connection((self.pinned_ip, port), timeout, self.source_address)
        if not self.implicit_tls:
            return raw
        try:
            return self.tls_context.wrap_socket(raw, server_hostname=host)
        except BaseException:
            raw.close()
            raise


def send_smtp_sync(settings, credentials, recipient, subject, body, message_id):
    host, port, mode = settings["host"], settings["port"], settings["tls_mode"]
    if (mode, port) not in (("ssl", 465), ("starttls", 587)):
        raise DeliveryFailure("invalid_smtp_tls")
    ip = resolve_public(host, port)
    smtp, started_data = None, False
    try:
        smtp = PinnedSMTP(host, port, ip=ip, context=ssl.create_default_context(), implicit_tls=mode == "ssl")
        smtp.ehlo()
        if mode == "starttls":
            smtp.starttls(context=ssl.create_default_context())  # certificate + original hostname verified
            smtp.ehlo()
        smtp.login(settings["username"], credentials["password"])
        if recipient is None:
            return "authenticated"  # Connection test deliberately sends no DATA.
        mail = EmailMessage()
        mail["From"], mail["To"], mail["Subject"], mail["Message-ID"] = settings["from_email"], recipient, subject, message_id
        mail.set_content(body)
        started_data = True
        refused = smtp.send_message(mail, from_addr=settings["from_email"], to_addrs=[recipient])
        if refused:
            raise DeliveryFailure("smtp_recipient_refused")
        # Acceptance is known now. A QUIT failure must not turn it into an apparent send failure.
        with suppress(Exception):
            smtp.quit()
        return message_id
    except DeliveryFailure:
        raise
    except smtplib.SMTPAuthenticationError:
        raise DeliveryFailure("smtp_credentials_rejected") from None
    except (smtplib.SMTPRecipientsRefused, smtplib.SMTPSenderRefused, smtplib.SMTPDataError):
        raise DeliveryFailure("smtp_message_refused") from None
    except (smtplib.SMTPNotSupportedError, ssl.SSLError):
        raise DeliveryFailure("smtp_tls_failed", uncertain=started_data) from None
    except Exception:
        raise DeliveryFailure("smtp_connection_failed", uncertain=started_data) from None
    finally:
        if smtp is not None:
            with suppress(Exception):
                smtp.close()


class Transports:
    def __init__(self):
        # Reuse the application's HTTPX URL redaction, including when business support is disabled.
        from steer.support_channels.transports import install_log_filter
        install_log_filter()

    async def smtp(self, settings, credentials, recipient, subject, body, message_id):
        return await asyncio.to_thread(send_smtp_sync, settings, credentials, recipient, subject, body, message_id)

    async def telegram(self, app, recipient, body):
        engine = app.engines.get("telegram")
        client = engine.ensure_client() if engine else None
        if client is None:
            raise DeliveryFailure("telegram_not_configured")
        try:
            result = await client.send_message(recipient, body)
        except Exception as exc:
            import httpx
            if isinstance(exc, httpx.HTTPStatusError) and 400 <= exc.response.status_code < 500:
                raise DeliveryFailure("telegram_message_refused") from None
            raise DeliveryFailure("telegram_send_unknown", uncertain=True) from None
        if not isinstance(result, dict) or result.get("message_id") is None:
            raise DeliveryFailure("telegram_send_unknown", uncertain=True)
        return str(result["message_id"])
