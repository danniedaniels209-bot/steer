"""File storage for everything STEER keeps as bytes: uploads, generated PDFs/Word/Excel, images, app update files.

Two backends behind one small interface:
- local (default, development): files under STEER_STORAGE_DIR (default ./data/store)
- r2 (production on Render, whose disk is wiped on every restart): Cloudflare R2, S3-compatible
      STEER_STORAGE_BACKEND=r2, STEER_R2_ACCOUNT_ID, STEER_R2_ACCESS_KEY_ID, STEER_R2_SECRET_ACCESS_KEY, STEER_R2_BUCKET
- s3 (any S3-compatible store, e.g. Supabase Storage: free, no card)
      STEER_STORAGE_BACKEND=s3, STEER_S3_ENDPOINT (https://<project-ref>.supabase.co/storage/v1/s3), STEER_S3_REGION,
      STEER_S3_ACCESS_KEY_ID, STEER_S3_SECRET_ACCESS_KEY, STEER_S3_BUCKET

Records in the database keep a REF string, not a disk path:
    store://<key>        an object written through this module (local or R2, whichever is configured)
    any other string     a legacy absolute/relative disk path from before this module existed (still readable)

Use:
    ref = await storage.put("files/u1/abc_report.pdf", data, "application/pdf")
    data = await storage.read(ref)          # None if missing
    await storage.delete(ref)
Keys are built by the caller from IDs, never from raw user input (see safe_key).
"""

from __future__ import annotations

import asyncio
import logging
import os
import re
from pathlib import Path
from typing import Protocol

from steer.config import clean_env_value

logger = logging.getLogger(__name__)

PREFIX = "store://"
_KEY_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/-]{0,500}$")


class StorageError(Exception):
    pass


def safe_key(*parts: str) -> str:
    """Join parts into an object key, removing anything that could escape a folder."""
    cleaned = []
    for p in parts:
        seg = re.sub(r"[^A-Za-z0-9._-]+", "_", str(p)).strip("._")[:150]
        if seg:
            cleaned.append(seg)
    key = "/".join(cleaned)
    if not key or not _KEY_RE.match(key) or ".." in key.split("/"):
        raise StorageError("invalid storage key")
    return key


class Backend(Protocol):
    name: str

    def put(self, key: str, data: bytes, content_type: str) -> None: ...
    def get(self, key: str) -> bytes | None: ...
    def delete(self, key: str) -> None: ...


class LocalBackend:
    name = "local"

    def __init__(self, root: str | Path) -> None:
        self.root = Path(root).resolve()

    def _path(self, key: str) -> Path:
        p = (self.root / key).resolve()
        if not p.is_relative_to(self.root):
            raise StorageError("invalid storage key")
        return p

    def put(self, key: str, data: bytes, content_type: str) -> None:
        p = self._path(key)
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(p.name + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(p)

    def get(self, key: str) -> bytes | None:
        p = self._path(key)
        return p.read_bytes() if p.is_file() else None

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)


class R2Backend:
    name = "r2"

    def __init__(self, account_id: str, access_key: str, secret_key: str, bucket: str, client=None) -> None:
        if not (account_id and access_key and secret_key and bucket):
            raise StorageError("R2 storage needs STEER_R2_ACCOUNT_ID, STEER_R2_ACCESS_KEY_ID, STEER_R2_SECRET_ACCESS_KEY and STEER_R2_BUCKET")
        self.bucket = bucket
        if client is None:
            from .s3 import S3Client

            client = S3Client(f"https://{account_id}.r2.cloudflarestorage.com", access_key, secret_key, region="auto")
        self.client = client

    def put(self, key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type or "application/octet-stream")

    def get(self, key: str) -> bytes | None:
        try:
            obj = self.client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:  # noqa: BLE001 - botocore ClientError
            code = getattr(exc, "response", {}).get("Error", {}).get("Code") if hasattr(exc, "response") else None
            if code in ("NoSuchKey", "404", "NotFound"):
                return None
            raise StorageError("file storage is unavailable right now") from exc
        return obj["Body"].read()

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)


class S3Backend(R2Backend):
    """Any S3-compatible store (Supabase Storage, MinIO, ...). Same object operations as R2."""
    name = "s3"

    def __init__(self, endpoint: str, region: str, access_key: str, secret_key: str, bucket: str, client=None) -> None:
        if not (endpoint and access_key and secret_key and bucket):
            raise StorageError("S3 storage needs STEER_S3_ENDPOINT, STEER_S3_ACCESS_KEY_ID, STEER_S3_SECRET_ACCESS_KEY and STEER_S3_BUCKET")
        if not endpoint.startswith("https://"):
            raise StorageError("STEER_S3_ENDPOINT must be an https:// address")
        self.bucket = bucket
        if client is None:
            from .s3 import S3Client

            client = S3Client(endpoint, access_key, secret_key, region=region or "us-east-1")
        self.client = client


_backend: Backend | None = None
_health_status: str = "ok"


def backend_name() -> str:
    """Return configured storage kind ('s3', 'r2', or 'local') without raising on missing credentials."""
    if _backend is not None and getattr(_backend, "name", None) in ("local", "r2", "s3"):
        return _backend.name
    kind = clean_env_value("STEER_STORAGE_BACKEND", os.environ.get("STEER_STORAGE_BACKEND"), default="local", warn=False).lower()
    return kind if kind in ("local", "r2", "s3") else "local"


def health_status() -> str:
    """Return 'ok' or 'failed' from the latest startup storage self-check."""
    return _health_status


def backend() -> Backend:
    global _backend
    if _backend is None:
        kind = clean_env_value("STEER_STORAGE_BACKEND", os.environ.get("STEER_STORAGE_BACKEND"), default="local").lower()
        if kind == "r2":
            _backend = R2Backend(
                clean_env_value("STEER_R2_ACCOUNT_ID", os.environ.get("STEER_R2_ACCOUNT_ID")),
                clean_env_value("STEER_R2_ACCESS_KEY_ID", os.environ.get("STEER_R2_ACCESS_KEY_ID")),
                clean_env_value("STEER_R2_SECRET_ACCESS_KEY", os.environ.get("STEER_R2_SECRET_ACCESS_KEY")),
                clean_env_value("STEER_R2_BUCKET", os.environ.get("STEER_R2_BUCKET")),
            )
        elif kind == "s3":
            _backend = S3Backend(
                clean_env_value("STEER_S3_ENDPOINT", os.environ.get("STEER_S3_ENDPOINT")),
                clean_env_value("STEER_S3_REGION", os.environ.get("STEER_S3_REGION")),
                clean_env_value("STEER_S3_ACCESS_KEY_ID", os.environ.get("STEER_S3_ACCESS_KEY_ID")),
                clean_env_value("STEER_S3_SECRET_ACCESS_KEY", os.environ.get("STEER_S3_SECRET_ACCESS_KEY")),
                clean_env_value("STEER_S3_BUCKET", os.environ.get("STEER_S3_BUCKET")),
            )
        elif kind == "local":
            _backend = LocalBackend(clean_env_value("STEER_STORAGE_DIR", os.environ.get("STEER_STORAGE_DIR"), default="./data/store"))
        else:
            raise StorageError("STEER_STORAGE_BACKEND must be local, r2 or s3")
    return _backend


def set_backend(b: Backend | None) -> None:
    """Tests and startup can swap the backend (None = rebuild from the environment next time)."""
    global _backend, _health_status
    _backend = b
    _health_status = "ok"


async def self_check() -> str:
    """On boot with s3/r2, perform a tiny put/get/delete under healthcheck/ and record ok/failed without crashing."""
    global _health_status
    kind = backend_name()
    try:
        b = backend()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Storage startup self-check (%s) failed: %s", kind, type(exc).__name__)
        _health_status = "failed"
        return _health_status

    if b.name not in ("s3", "r2"):
        _health_status = "ok"
        return _health_status

    key = "healthcheck/probe"
    probe = b"ok"
    try:
        await asyncio.to_thread(b.put, key, probe, "text/plain")
        got = await asyncio.to_thread(b.get, key)
        await asyncio.to_thread(b.delete, key)
        if got != probe:
            raise StorageError("storage healthcheck read mismatch")
        _health_status = "ok"
    except Exception as exc:  # noqa: BLE001
        logger.warning("Storage startup self-check (%s) failed: %s", b.name, type(exc).__name__)
        try:
            await asyncio.to_thread(b.delete, key)
        except Exception:  # noqa: BLE001
            pass
        _health_status = "failed"
    return _health_status


async def put(key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
    if not _KEY_RE.match(key) or ".." in key.split("/"):
        raise StorageError("invalid storage key")
    await asyncio.to_thread(backend().put, key, data, content_type)
    return PREFIX + key


async def read(ref: str | None) -> bytes | None:
    if not ref:
        return None
    if ref.startswith(PREFIX):
        return await asyncio.to_thread(backend().get, ref[len(PREFIX):])
    p = Path(ref)  # legacy disk path written before this module existed
    return await asyncio.to_thread(p.read_bytes) if p.is_file() else None


async def delete(ref: str | None) -> None:
    if not ref:
        return
    if ref.startswith(PREFIX):
        try:
            await asyncio.to_thread(backend().delete, ref[len(PREFIX):])
        except Exception:  # noqa: BLE001 - deleting is best effort; the database row is what matters
            pass
        return
    try:
        Path(ref).unlink(missing_ok=True)
    except OSError:
        pass
