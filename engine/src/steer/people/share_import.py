"""Receiver-owned snapshot library and resumable raw file import. No imported action is executed."""
import base64
import hashlib
import math
from pathlib import PurePosixPath
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError

from steer.api.deps import current_user, get_app, get_session
from steer.auth.private_api import AuthPrivateRoute
from steer.documents.models import DocumentRecord
from steer.storage import StorageError
from . import nearby
from .models import NearbyShareChunk, NearbyShareCopy
from .nearby_api import Import

router = APIRouter(prefix="/v1/share", tags=["nearby shares"], route_class=AuthPrivateRoute)
Kind = Literal["document", "file", "image", "deck", "quiz", "lesson_plan", "notes", "memory", "contact", "task", "list", "space_item", "product_list", "price_list", "catalogue", "invoice", "quotation", "voice_note", "snapshot"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SharedFile(Input):
    id: str = Field(pattern=r"^[a-f0-9]{32}$")
    name: str = Field(pattern=r"^[^\x00-\x1f/\\]{1,160}$")
    mime: str = Field(max_length=120, pattern=r"^[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+$")
    size: int = Field(ge=0, le=25 * 1024 * 1024)
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    chunk_size: Literal[2048, 49152]


class SharedItem(Input):
    kind: Kind
    title: str = Field(min_length=1, max_length=200)
    data: dict = Field(default_factory=dict)
    files: list[str] = Field(default_factory=list, max_length=16)


class Manifest(Input):
    v: Literal[1]
    title: str = Field(min_length=1, max_length=200)
    items: list[SharedItem] = Field(min_length=1, max_length=100)
    files: list[SharedFile] = Field(default_factory=list, max_length=16)


class Chunk(Input):
    data: str = Field(max_length=65536)


async def owned(s, user, copy_id):
    row = await s.get(NearbyShareCopy, copy_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "shared copy not found")
    if row.status == "deleted":
        raise HTTPException(410, "shared copy was removed")
    return row


ALLOWED_SHARE_MIMES = frozenset({
    "text/plain", "text/csv", "text/markdown",
    "application/pdf", "application/json", "application/octet-stream", "application/zip",
    "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "image/png", "image/jpeg", "image/webp", "image/gif",
    "audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/webm", "audio/x-m4a",
    "video/mp4", "video/webm", "video/quicktime",
})
BLOCKED_SHARE_EXTENSIONS = frozenset({
    ".html", ".htm", ".xhtml", ".svg", ".svgz", ".js", ".mjs", ".cjs",
    ".apk", ".aab", ".exe", ".dll", ".msi", ".bat", ".cmd", ".ps1", ".sh", ".vbs", ".scr", ".com", ".jar", ".dmg", ".pkg",
})


def _validate_file_type(file_info: SharedFile) -> None:
    mime = file_info.mime.strip().lower()
    ext = PurePosixPath(file_info.name).suffix.lower()
    if mime not in ALLOWED_SHARE_MIMES or ext in BLOCKED_SHARE_EXTENSIONS:
        raise HTTPException(422, "file type is not allowed for nearby share")


def manifest(value):
    try:
        result = Manifest.model_validate(value)
    except (ValidationError, RecursionError):
        raise HTTPException(422, "invalid share bundle") from None
    for f in result.files:
        _validate_file_type(f)
    ids = {f.id for f in result.files}
    if len(ids) != len(result.files) or sum(f.size for f in result.files) > 100 * 1024 * 1024 or any(set(item.files) - ids for item in result.items):
        raise HTTPException(422, "invalid share file references or size")
    return result


async def state(s, row):
    chunks = (await s.scalars(select(NearbyShareChunk).where(NearbyShareChunk.copy_id == row.id))).all()
    have = {(chunk.file_id, chunk.chunk_index) for chunk in chunks}
    return {"id": row.id, "owner_id": row.user_id, "source_user": row.source_user, "status": row.status,
        "manifest": row.manifest, "documents": row.documents, "entities": row.entities,
        "missing": {f["id"]: [i for i in range(math.ceil(f["size"] / f["chunk_size"])) if (f["id"], i) not in have]
            for f in row.manifest["files"]} if row.status != "ready" else {}}


async def structured_copies(s, row):
    """Use existing transactional models/importer; never inherit IDs, watchers or shared-space authority."""
    from steer.contacts.models import Contact
    from steer.education.sharing import import_transport_bundle
    from steer.tools.tasks import Task
    entities = dict(row.entities or {})
    for index, item in enumerate(row.manifest["items"]):
        if str(index) in entities:
            continue
        stable_id = hashlib.sha256(f"share-item:{row.user_id}:{row.id}:{index}".encode()).hexdigest()[:32]
        data = item["data"]
        notes = data.get("notes") if isinstance(data.get("notes"), str) else None
        if item["kind"] == "task":
            old = await s.get(Task, stable_id)
            if old is None:
                s.add(Task(id=stable_id, user_id=row.user_id, title=item["title"], notes=notes[:4000] if notes else None,
                    priority=2, status="open", source="user"))
            elif old.user_id != row.user_id:
                raise HTTPException(409, "imported task ID conflict")
            entities[str(index)] = {"kind": "task", "id": stable_id}
        elif item["kind"] == "contact":
            old = await s.get(Contact, stable_id)
            if old is None:
                email = data.get("primary_email") if isinstance(data.get("primary_email"), str) else None
                phone = data.get("primary_phone") if isinstance(data.get("primary_phone"), str) else None
                s.add(Contact(id=stable_id, user_id=row.user_id, name=item["title"], primary_email=email[:256] if email else None,
                    primary_phone=phone[:64] if phone else None, notes=notes[:4000] if notes else None))
            elif old.user_id != row.user_id:
                raise HTTPException(409, "imported contact ID conflict")
            entities[str(index)] = {"kind": "contact", "id": stable_id}
        elif item["kind"] in ("deck", "quiz", "notes"):
            try:
                imported = await import_transport_bundle(s, row.user_id, {"kind": item["kind"], "title": item["title"],
                    "payload": data, "version": 1, "permission_default": "viewer", "join_rule": "code"})
            except (ValueError, TypeError, RecursionError):
                raise HTTPException(422, "invalid shared classroom item") from None
            entities[str(index)] = {"kind": "education", "id": imported["share"]["id"]}
    row.entities = entities


@router.post("/import")
async def begin(body: Import, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "share-import", 30)
    content = await nearby.validate_delivery(s, app, user, **body.model_dump())
    if content.kind != "share" or content.to_user != user:
        raise HTTPException(403, "only the selected receiver imports this bundle")
    checked = manifest(content.payload.get("manifest"))
    digest = hashlib.sha256(body.body.encode()).hexdigest()
    row = await s.get(NearbyShareCopy, content.id)
    if row:
        if row.user_id != user or row.body_hash != digest:
            raise HTTPException(409, "share ID already has different content")
        if row.status == "deleted":
            raise HTTPException(410, "shared copy was removed; select a new share to import again")
        return await state(s, row)
    pending = (await s.scalars(select(NearbyShareCopy).where(NearbyShareCopy.user_id == user, NearbyShareCopy.status.in_(("pending", "finalizing"))).limit(11))).all()
    size = sum(f["size"] for copy in pending for f in copy.manifest["files"])
    if len(pending) >= 10 or size + sum(f.size for f in checked.files) > 256 * 1024 * 1024:
        raise HTTPException(409, "finish or remove older pending imports first")
    row = NearbyShareCopy(id=content.id, user_id=user, source_user=content.from_user, body_hash=digest,
        manifest=checked.model_dump(), documents={}, entities={}, status="pending" if checked.files else "ready")
    try:
        s.add(row)
        if not checked.files:
            await structured_copies(s, row)
        await s.commit()
    except IntegrityError:
        await s.rollback()
        row = await owned(s, user, content.id)
        if row.body_hash != digest:
            raise HTTPException(409, "share ID already has different content") from None
    return await state(s, row)


@router.get("/copies")
async def copies(s=Depends(get_session), user=Depends(current_user)):
    rows = (await s.scalars(select(NearbyShareCopy).where(NearbyShareCopy.user_id == user, NearbyShareCopy.status != "deleted")
        .order_by(NearbyShareCopy.created_at.desc()).limit(100))).all()
    return [await state(s, row) for row in rows]


@router.get("/import/{copy_id}")
async def status(copy_id: str, s=Depends(get_session), user=Depends(current_user)):
    return await state(s, await owned(s, user, copy_id))


@router.put("/import/{copy_id}/files/{file_id}/chunks/{index}")
async def chunk(copy_id: str, file_id: str, index: int, body: Chunk, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "share-chunk", 600, 60)
    row = await owned(s, user, copy_id)
    info = next((f for f in row.manifest["files"] if f["id"] == file_id), None)
    if row.status != "pending" or info is None or index < 0 or index >= math.ceil(info["size"] / info["chunk_size"]):
        raise HTTPException(409, "file chunk is not expected")
    try:
        data = base64.b64decode(body.data, validate=True)
    except (ValueError, TypeError):
        raise HTTPException(422, "invalid file chunk") from None
    if len(data) != min(info["chunk_size"], info["size"] - index * info["chunk_size"]):
        raise HTTPException(422, "invalid file chunk size")
    digest = hashlib.sha256(data).hexdigest()
    prior = await s.scalar(select(NearbyShareChunk).where(NearbyShareChunk.copy_id == row.id,
        NearbyShareChunk.file_id == file_id, NearbyShareChunk.chunk_index == index))
    if prior:
        if prior.sha256 != digest:
            raise HTTPException(409, "file chunk already has different bytes")
        return {"accepted": True, "duplicate": True}
    from steer import storage
    try:
        ref = await storage.put(storage.safe_key("nearby", user, row.id, file_id, str(index)), data, "application/octet-stream")
    except StorageError:
        raise HTTPException(503, "share storage is unavailable") from None
    s.add(NearbyShareChunk(copy_id=row.id, file_id=file_id, chunk_index=index, sha256=digest, storage_path=ref))
    try:
        await s.commit()
    except IntegrityError:
        await s.rollback()
        prior = await s.scalar(select(NearbyShareChunk).where(NearbyShareChunk.copy_id == row.id,
            NearbyShareChunk.file_id == file_id, NearbyShareChunk.chunk_index == index))
        if prior is None or prior.sha256 != digest:
            raise HTTPException(409, "concurrent file chunk conflict") from None
    return {"accepted": True, "duplicate": False}


@router.post("/import/{copy_id}/finish")
async def finish(copy_id: str, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "share-finish", 10)
    async with app.engines["people"].share_finish_slots:
        row = await owned(s, user, copy_id)
        if row.status == "ready":
            return await state(s, row)
        claim = await s.execute(update(NearbyShareCopy).where(NearbyShareCopy.id == copy_id,
            NearbyShareCopy.status == "pending").values(status="finalizing").execution_options(synchronize_session=False))
        if claim.rowcount != 1:
            raise HTTPException(409, "share is being finalized; retry shortly")
        await s.commit()
        try:
            return await finish_copy(copy_id, s, user)
        except Exception:
            await s.rollback()
            await s.execute(update(NearbyShareCopy).where(NearbyShareCopy.id == copy_id,
                NearbyShareCopy.status == "finalizing").values(status="pending"))
            await s.commit()
            raise


async def finish_copy(copy_id, s, user):
    row = await owned(s, user, copy_id)
    if row.status == "ready":
        return await state(s, row)
    from steer import storage
    documents = {}
    for info in row.manifest["files"]:
        chunks = (await s.scalars(select(NearbyShareChunk).where(NearbyShareChunk.copy_id == row.id,
            NearbyShareChunk.file_id == info["id"]).order_by(NearbyShareChunk.chunk_index))).all()
        if len(chunks) != math.ceil(info["size"] / info["chunk_size"]):
            raise HTTPException(409, "file transfer is incomplete")
        data = bytearray()
        try:
            for part in chunks:
                value = await storage.read(part.storage_path)
                if value is None or hashlib.sha256(value).hexdigest() != part.sha256:
                    raise HTTPException(409, "stored file chunk is missing or changed")
                data.extend(value)
            if len(data) != info["size"] or hashlib.sha256(data).hexdigest() != info["sha256"]:
                raise HTTPException(422, "received file checksum does not match")
            doc_id = hashlib.sha256(f"nearby:{user}:{row.id}:{info['id']}".encode()).hexdigest()[:32]
            ref = await storage.put(storage.safe_key("documents", user, f"{doc_id}_{info['name']}"), bytes(data), info["mime"])
        except StorageError:
            raise HTTPException(503, "share storage is unavailable") from None
        prior = await s.get(DocumentRecord, doc_id)
        if prior is None:
            # Raw, owned file copy; parsing/OCR/AI are separate explicit operations.
            s.add(DocumentRecord(id=doc_id, user_id=user, filename=info["name"], mime_type=info["mime"],
                extension=PurePosixPath(info["name"]).suffix.lower()[:16], size_bytes=info["size"], sha256=info["sha256"], storage_path=ref, status="ready"))
        elif prior.user_id != user or prior.sha256 != info["sha256"]:
            raise HTTPException(409, "imported document ID conflict")
        documents[info["id"]] = doc_id
    row.documents, row.status = documents, "ready"
    await structured_copies(s, row)
    try:
        await s.commit()
    except IntegrityError:
        await s.rollback()
        row = await owned(s, user, copy_id)
        if row.status != "ready":
            raise HTTPException(409, "concurrent import changed; retry finish") from None
    return await state(s, row)


@router.delete("/import/{copy_id}")
async def remove(copy_id: str, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "share-delete", 30, 60)
    row = await owned(s, user, copy_id)
    if row.status == "finalizing":
        raise HTTPException(409, "wait for finalization before removing this copy")
    chunks = (await s.scalars(select(NearbyShareChunk).where(NearbyShareChunk.copy_id == copy_id))).all()
    await s.execute(delete(NearbyShareChunk).where(NearbyShareChunk.copy_id == copy_id))
    row.status, row.manifest, row.documents, row.entities = "deleted", {}, {}, {}
    await s.commit()
    from steer import storage
    for part in chunks:
        await storage.delete(part.storage_path)
    return {"removed": True}
