"""Authenticated encryption binds each credential/job payload to its tenant and purpose."""
import json

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException


class ChannelCipher:
    def __init__(self, secret):
        self._cipher = None
        try:
            self._cipher = Fernet(secret.encode("ascii")) if secret else None
        except (ValueError, UnicodeError):
            pass

    def cipher(self):
        if self._cipher is None:
            raise HTTPException(503, "support channels require a valid Fernet STEER_SECRET_KEY")
        return self._cipher

    def seal(self, scope, payload):
        return self.cipher().encrypt(json.dumps({"scope": scope, "payload": payload},
            separators=(",", ":"), ensure_ascii=False).encode()).decode()

    def open(self, scope, ciphertext):
        try:
            data = json.loads(self.cipher().decrypt(ciphertext.encode()))
            if data["scope"] != scope:
                raise ValueError
            return data["payload"]
        except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
            raise HTTPException(503, "support channel data cannot be decrypted") from None


def connection_scope(connection):
    return f"connection:{connection.id}:{connection.workspace_id}:{connection.channel}:{connection.external_id}"


def job_scope(job, purpose):
    return f"{purpose}:{job.id}:{job.workspace_id}:{job.connection_id}"
