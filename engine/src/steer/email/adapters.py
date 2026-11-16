"""Inbox adapters for IMAP and Microsoft Graph mail."""

from __future__ import annotations

import asyncio
import email
import imaplib
import ipaddress
import re
import socket
import ssl
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.header import decode_header
from email.message import Message
from email.utils import getaddresses, parsedate_to_datetime
import logging
from typing import Any, Callable, Protocol

import httpx
from bs4 import BeautifulSoup

from steer.search.safe_net import is_private_ip

logger = logging.getLogger(__name__)

MAX_IMAP_FETCH_LIMIT = 100
MAX_EMAIL_BYTES = 10 * 1024 * 1024
_IMAP_TIMEOUT_SECONDS = 20.0
_RFC822_SIZE_RE = re.compile(rb"RFC822\.SIZE\s+(\d+)", re.IGNORECASE)


class MailAdapterError(RuntimeError):
    """Raised when an inbox adapter cannot connect, authenticate, or parse messages."""


@dataclass
class RawEmailMessage:
    external_id: str
    subject: str
    sender: str
    recipients: list[str] = field(default_factory=list)
    thread_id: str | None = None
    message_id_header: str | None = None
    in_reply_to: str | None = None
    folder: str = "INBOX"
    direction: str = "inbound"  # inbound | outbound
    received_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    body_text: str | None = None


class MailInboxAdapter(Protocol):
    provider: str

    async def fetch_recent(
        self,
        *,
        limit: int = 20,
        folder: str = "INBOX",
        since: datetime | None = None,
    ) -> list[RawEmailMessage]: ...


def _decode_mime_header(value: str | None) -> str:
    if not value:
        return ""
    parts: list[str] = []
    for chunk, charset in decode_header(value):
        if isinstance(chunk, bytes):
            parts.append(chunk.decode(charset or "utf-8", errors="replace"))
        else:
            parts.append(chunk)
    return "".join(parts).strip()


def _extract_addresses(values: list[str]) -> list[str]:
    pairs = getaddresses(values)
    out: list[str] = []
    for name, addr in pairs:
        name = _decode_mime_header(name)
        addr = addr.strip()
        if addr:
            out.append(f"{name} <{addr}>" if name else addr)
    return out


def _extract_plain_text(msg: Message) -> str:
    text_parts: list[str] = []
    html_parts: list[str] = []
    if msg.is_multipart():
        for part in msg.walk():
            disposition = str(part.get("Content-Disposition") or "").lower()
            if "attachment" in disposition:
                continue
            ctype = part.get_content_type()
            payload = part.get_payload(decode=True)
            if payload is None:
                continue
            charset = part.get_content_charset() or "utf-8"
            decoded = payload.decode(charset, errors="replace")
            if ctype == "text/plain":
                text_parts.append(decoded)
            elif ctype == "text/html":
                html_parts.append(decoded)
    else:
        payload = msg.get_payload(decode=True)
        if isinstance(payload, bytes):
            charset = msg.get_content_charset() or "utf-8"
            decoded = payload.decode(charset, errors="replace")
            if msg.get_content_type() == "text/html":
                html_parts.append(decoded)
            else:
                text_parts.append(decoded)
        elif isinstance(payload, str):
            text_parts.append(payload)

    if text_parts:
        return "\n".join(text_parts).strip()
    if html_parts:
        soup = BeautifulSoup("\n".join(html_parts), "lxml")
        return soup.get_text("\n", strip=True)
    return ""


def _parse_rfc2822_message(
    raw_bytes: bytes,
    *,
    external_id: str,
    folder: str,
    owner_email: str | None = None,
) -> RawEmailMessage:
    msg = email.message_from_bytes(raw_bytes)
    subject = _decode_mime_header(msg.get("Subject")) or "(no subject)"
    sender_list = _extract_addresses([msg.get("From", "")])
    sender = sender_list[0] if sender_list else _decode_mime_header(msg.get("From")) or "unknown"
    recipients = _extract_addresses(msg.get_all("To", []) + msg.get_all("Cc", []))
    message_id_hdr = (msg.get("Message-ID") or "").strip() or None
    in_reply_to = (msg.get("In-Reply-To") or "").strip() or None
    references = (msg.get("References") or "").strip().split()
    thread_id = references[0] if references else (in_reply_to or message_id_hdr or subject)

    raw_date = msg.get("Date")
    received_at = datetime.now(timezone.utc)
    if raw_date:
        try:
            dt = parsedate_to_datetime(raw_date)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            received_at = dt.astimezone(timezone.utc)
        except (TypeError, ValueError):
            pass

    direction = "inbound"
    if owner_email and owner_email.lower() in sender.lower():
        direction = "outbound"

    return RawEmailMessage(
        external_id=str(external_id),
        thread_id=thread_id,
        message_id_header=message_id_hdr,
        in_reply_to=in_reply_to,
        subject=subject,
        sender=sender,
        recipients=recipients,
        folder=folder,
        direction=direction,
        received_at=received_at,
        body_text=_extract_plain_text(msg),
    )


def validate_imap_host_literal(host: str) -> str:
    """Reject empty, control-char, local, or private-IP literal IMAP hosts (SSRF guard)."""
    clean = str(host or "").strip().rstrip(".").strip("[]")
    if not clean or any(ch.isspace() or ord(ch) < 32 for ch in clean):
        raise MailAdapterError("Invalid IMAP host.")
    low = clean.lower()
    if (
        low in ("localhost", "localhost.localdomain", "ip6-localhost")
        or low.endswith(".localhost")
        or low.endswith(".local")
        or low.endswith(".internal")
        or low.endswith(".localdomain")
    ):
        raise MailAdapterError("Refusing IMAP connection to local or internal host.")
    try:
        ipaddress.ip_address(clean.split("%", 1)[0])
        is_literal = True
    except ValueError:
        is_literal = False
    if is_literal and is_private_ip(clean):
        raise MailAdapterError("Refusing IMAP connection to private, loopback, or non-public IP address.")
    return clean


def resolve_public_host(host: str, port: int) -> str:
    """Resolve an IMAP hostname once and verify every returned IP is public before TCP connect."""
    clean = validate_imap_host_literal(host)
    try:
        infos = socket.getaddrinfo(clean, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise MailAdapterError(f"Could not resolve IMAP host '{clean}': {exc}") from exc
    addresses = list(dict.fromkeys(str(info[4][0]) for info in infos))
    if not addresses or any(is_private_ip(ip) for ip in addresses):
        raise MailAdapterError("Refusing IMAP connection to private, loopback, or non-public IP address.")
    return addresses[0]


class _PinnedIMAP4(imaplib.IMAP4):
    """IMAP4 client pinned to a validated public IP so DNS cannot rebind after validation."""

    def __init__(self, host: str, port: int, *, pinned_ip: str, timeout: float = _IMAP_TIMEOUT_SECONDS) -> None:
        self._pinned_ip = pinned_ip
        super().__init__(host, port, timeout=timeout)

    def _create_socket(self, timeout: float | None):
        if timeout is not None and not timeout:
            raise ValueError("Non-blocking socket (timeout=0) is not supported")
        return socket.create_connection((self._pinned_ip, self.port), timeout)


class _PinnedIMAP4_SSL(imaplib.IMAP4_SSL):
    """IMAP4_SSL client pinned to a validated public IP while preserving TLS SNI and hostname verification."""

    def __init__(
        self,
        host: str,
        port: int,
        *,
        pinned_ip: str,
        ssl_context: ssl.SSLContext,
        timeout: float = _IMAP_TIMEOUT_SECONDS,
    ) -> None:
        self._pinned_ip = pinned_ip
        super().__init__(host, port, ssl_context=ssl_context, timeout=timeout)

    def _create_socket(self, timeout: float | None):
        if timeout is not None and not timeout:
            raise ValueError("Non-blocking socket (timeout=0) is not supported")
        raw = socket.create_connection((self._pinned_ip, self.port), timeout)
        try:
            return self.ssl_context.wrap_socket(raw, server_hostname=self.host)
        except BaseException:
            raw.close()
            raise


class IMAPAdapter:
    """Standard IMAP inbox adapter for user-owned email accounts."""

    provider = "imap"

    def __init__(
        self,
        *,
        host: str,
        username: str,
        password: str,
        port: int = 993,
        use_ssl: bool = True,
        owner_email: str | None = None,
        timeout: float = _IMAP_TIMEOUT_SECONDS,
        max_message_bytes: int = MAX_EMAIL_BYTES,
        client_factory: Callable[..., Any] | None = None,
    ) -> None:
        self.host = host
        self.username = username
        self.password = password
        self.port = port
        self.use_ssl = use_ssl
        self.owner_email = owner_email or username
        self.timeout = max(1.0, float(timeout))
        self.max_message_bytes = max(1024, int(max_message_bytes))
        self._client_factory = client_factory

    def _fetch_sync(
        self,
        *,
        limit: int,
        folder: str,
        since: datetime | None,
    ) -> list[RawEmailMessage]:
        eff_limit = max(1, min(int(limit), MAX_IMAP_FETCH_LIMIT))
        clean_host = validate_imap_host_literal(self.host)
        ssl_ctx = ssl.create_default_context()
        if self._client_factory is not None:
            conn = self._client_factory(clean_host, self.port)
        else:
            pinned_ip = resolve_public_host(clean_host, self.port)
            if self.use_ssl:
                conn = _PinnedIMAP4_SSL(
                    clean_host,
                    self.port,
                    pinned_ip=pinned_ip,
                    ssl_context=ssl_ctx,
                    timeout=self.timeout,
                )
            else:
                conn = _PinnedIMAP4(
                    clean_host,
                    self.port,
                    pinned_ip=pinned_ip,
                    timeout=self.timeout,
                )

        if not self.use_ssl:
            try:
                st_tls, _ = conn.starttls(ssl_context=ssl_ctx)
                if st_tls != "OK":
                    raise MailAdapterError("IMAP STARTTLS upgrade failed; refusing plaintext login.")
            except MailAdapterError:
                try:
                    conn.logout()
                except Exception:
                    pass
                raise
            except Exception as exc:
                try:
                    conn.logout()
                except Exception:
                    pass
                raise MailAdapterError(f"IMAP STARTTLS failed: {exc}") from exc

        try:
            status, _ = conn.login(self.username, self.password)
            if status != "OK":
                raise MailAdapterError(f"IMAP login failed: {status}")
            status, _ = conn.select(folder, readonly=True)
            if status != "OK":
                raise MailAdapterError(f"IMAP folder '{folder}' not selectable: {status}")

            criteria = "ALL"
            if since is not None:
                criteria = f'(SINCE "{since.strftime("%d-%b-%Y")}")'
            status, data = conn.uid("search", None, criteria)
            if status != "OK":
                raise MailAdapterError(f"IMAP search failed: {status}")
            uids = (data[0] or b"").split()
            if not uids:
                return []

            results: list[RawEmailMessage] = []
            for uid in reversed(uids[-eff_limit:]):
                uid_str = uid.decode("ascii", errors="ignore") if isinstance(uid, bytes) else str(uid)
                sz_status, sz_data = conn.uid("fetch", uid, "(RFC822.SIZE)")
                if sz_status == "OK" and sz_data:
                    oversized = False
                    for item in sz_data:
                        hdr = item[0] if isinstance(item, tuple) else item
                        if isinstance(hdr, (bytes, bytearray)):
                            m = _RFC822_SIZE_RE.search(bytes(hdr))
                            if m and int(m.group(1)) > self.max_message_bytes:
                                oversized = True
                                break
                    if oversized:
                        logger.warning("Skipping oversized IMAP message uid=%s (>%d bytes)", uid_str, self.max_message_bytes)
                        continue
                f_status, msg_data = conn.uid("fetch", uid, "(RFC822)")
                if f_status != "OK" or not msg_data:
                    continue
                raw_bytes: bytes | None = None
                for item in msg_data:
                    if isinstance(item, tuple) and len(item) >= 2 and isinstance(item[1], (bytes, bytearray)):
                        raw_bytes = bytes(item[1])
                        break
                if raw_bytes is None:
                    continue
                if len(raw_bytes) > self.max_message_bytes:
                    logger.warning("Skipping oversized IMAP message uid=%s (%d bytes)", uid_str, len(raw_bytes))
                    continue
                results.append(
                    _parse_rfc2822_message(
                        raw_bytes,
                        external_id=uid_str,
                        folder=folder,
                        owner_email=self.owner_email,
                    )
                )
            return results
        except MailAdapterError:
            raise
        except Exception as exc:
            raise MailAdapterError(f"IMAP error: {exc}") from exc
        finally:
            try:
                conn.logout()
            except Exception:
                pass

    async def fetch_recent(
        self,
        *,
        limit: int = 20,
        folder: str = "INBOX",
        since: datetime | None = None,
    ) -> list[RawEmailMessage]:
        return await asyncio.to_thread(self._fetch_sync, limit=limit, folder=folder, since=since)


class MicrosoftGraphMailAdapter:
    """Microsoft Graph Mail adapter skeleton using per-user OAuth2 bearer token."""

    provider = "microsoft_graph"

    def __init__(
        self,
        *,
        access_token: str | None = None,
        owner_email: str | None = None,
        base_url: str = "https://graph.microsoft.com/v1.0",
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.access_token = access_token
        self.owner_email = owner_email
        self.base_url = base_url.rstrip("/")
        self._client = client

    def _headers(self) -> dict[str, str]:
        if not self.access_token:
            raise MailAdapterError("Microsoft Graph access_token is required")
        return {
            "Authorization": f"Bearer {self.access_token}",
            "Accept": "application/json",
        }

    async def fetch_recent(
        self,
        *,
        limit: int = 20,
        folder: str = "INBOX",
        since: datetime | None = None,
    ) -> list[RawEmailMessage]:
        headers = self._headers()
        params: dict[str, Any] = {
            "$top": max(1, min(int(limit), 100)),
            "$orderby": "receivedDateTime desc",
            "$select": "id,conversationId,internetMessageId,subject,from,toRecipients,ccRecipients,receivedDateTime,body,bodyPreview",
        }
        if since is not None:
            iso = since.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            params["$filter"] = f"receivedDateTime ge {iso}"

        url = f"{self.base_url}/me/mailFolders/{folder}/messages"
        owns_client = self._client is None
        client = self._client or httpx.AsyncClient(timeout=20.0)
        try:
            resp = await client.get(url, headers=headers, params=params)
            if resp.status_code >= 400:
                raise MailAdapterError(f"Graph mail fetch failed ({resp.status_code}): {resp.text[:240]}")
            data = resp.json()
        finally:
            if owns_client:
                await client.aclose()

        items: list[RawEmailMessage] = []
        for row in data.get("value") or []:
            from_addr = ((row.get("from") or {}).get("emailAddress") or {})
            sender_str = from_addr.get("address") or from_addr.get("name") or "unknown"
            if from_addr.get("name") and from_addr.get("address"):
                sender_str = f"{from_addr['name']} <{from_addr['address']}>"
            recipients = []
            for r in (row.get("toRecipients") or []) + (row.get("ccRecipients") or []):
                ea = r.get("emailAddress") or {}
                if ea.get("address"):
                    recipients.append(f"{ea['name']} <{ea['address']}>" if ea.get("name") else ea["address"])

            raw_dt = row.get("receivedDateTime")
            received_at = datetime.now(timezone.utc)
            if raw_dt:
                try:
                    received_at = datetime.fromisoformat(raw_dt.replace("Z", "+00:00")).astimezone(timezone.utc)
                except ValueError:
                    pass

            body_obj = row.get("body") or {}
            body_text = body_obj.get("content") or row.get("bodyPreview") or ""
            if body_obj.get("contentType", "").lower() == "html" and body_text:
                body_text = BeautifulSoup(body_text, "lxml").get_text("\n", strip=True)

            direction = "inbound"
            if self.owner_email and self.owner_email.lower() in sender_str.lower():
                direction = "outbound"

            items.append(
                RawEmailMessage(
                    external_id=str(row["id"]),
                    thread_id=row.get("conversationId") or str(row["id"]),
                    message_id_header=row.get("internetMessageId"),
                    subject=row.get("subject") or "(no subject)",
                    sender=sender_str,
                    recipients=recipients,
                    folder=folder,
                    direction=direction,
                    received_at=received_at,
                    body_text=body_text,
                )
            )
        return items
