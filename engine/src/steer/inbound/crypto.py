"""The relay signs the envelope and exact MIME bytes; ciphertext is tenant-bound."""
import hashlib
import hmac
import json
import re
import time

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def event_id(recipient: str, sender: str, body: bytes) -> str:
    return digest(f"{recipient}\n{sender}\n{digest(body)}".encode())


def signature(secret: str, timestamp: str, event: str, recipient: str, sender: str, body: bytes) -> str:
    canonical = f"v1\n{timestamp}\n{event}\n{recipient}\n{sender}\n{digest(body)}"
    return hmac.new(secret.encode(), canonical.encode(), hashlib.sha256).hexdigest()


def verify(secret: str, timestamp: str, event: str, recipient: str, sender: str, body: bytes, signed: str):
    if not re.fullmatch(r"[0-9]{10,11}", timestamp) or abs(time.time() - int(timestamp)) > 300:
        raise HTTPException(401, "invalid relay authentication")
    if not re.fullmatch(r"[0-9a-f]{64}", event) or not hmac.compare_digest(event, event_id(recipient, sender, body)):
        raise HTTPException(401, "invalid relay authentication")
    if not re.fullmatch(r"[0-9a-f]{64}", signed) or not hmac.compare_digest(signed, signature(secret, timestamp, event, recipient, sender, body)):
        raise HTTPException(401, "invalid relay authentication")


class Cipher:
    def __init__(self, secret):
        self._fernet = None
        try:
            self._fernet = Fernet(secret.encode("ascii")) if secret else None
        except (ValueError, UnicodeError):
            pass

    def ready(self):
        if self._fernet is None:
            raise HTTPException(503, "inbound requires a valid Fernet STEER_SECRET_KEY")
        return self._fernet

    def seal(self, scope, payload):
        return self.ready().encrypt(json.dumps({"scope": scope, "data": payload}, ensure_ascii=False).encode()).decode()

    def open(self, scope, ciphertext):
        try:
            payload = json.loads(self.ready().decrypt(ciphertext.encode()))
            if payload["scope"] != scope:
                raise ValueError
            return payload["data"]
        except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
            raise HTTPException(503, "inbound data cannot be decrypted") from None


def address_scope(row):
    return f"inbound-address:{row.id}:{row.user_id}:{row.generation}"


def message_scope(row):
    return f"inbound-message:{row.id}:{row.user_id}:{row.address_id}:{row.generation}"
