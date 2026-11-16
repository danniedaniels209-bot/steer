import json

from cryptography.fernet import Fernet, InvalidToken
from steer.agent.tools import ToolInputError


class Cipher:
    def __init__(self, secret):
        self._fernet = None
        try:
            self._fernet = Fernet(secret.encode("ascii")) if secret else None
        except (ValueError, UnicodeError):
            pass

    def ready(self):
        if self._fernet is None:
            raise ToolInputError("outbound requires a persistent Fernet STEER_SECRET_KEY")
        return self._fernet

    def seal(self, scope, payload):
        return self.ready().encrypt(json.dumps({"scope": scope, "payload": payload}, ensure_ascii=False).encode()).decode()

    def open(self, scope, ciphertext):
        try:
            payload = json.loads(self.ready().decrypt(ciphertext.encode()))
            if payload["scope"] != scope:
                raise ValueError
            return payload["payload"]
        except (InvalidToken, ValueError, KeyError, TypeError, UnicodeError):
            raise ToolInputError("outbound credentials or queued data cannot be decrypted") from None


def account_scope(row):
    return f"outbound-smtp:{row.id}:{row.user_id}:{row.generation}"


def delivery_scope(row):
    return f"outbound-delivery:{row.id}:{row.user_id}:{row.draft_id}:{row.channel}:{row.recipient}"
