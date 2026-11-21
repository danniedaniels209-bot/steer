"""Business logic for user memory CRUD, embeddings, and Python similarity search."""

from __future__ import annotations

import logging
import math
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.db import utcnow
from steer.memory.models import MEMORY_CATEGORIES, MemoryItem

logger = logging.getLogger(__name__)

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "has",
        "have",
        "in",
        "is",
        "it",
        "my",
        "of",
        "on",
        "or",
        "that",
        "the",
        "to",
        "was",
        "what",
        "when",
        "where",
        "who",
        "with",
    }
)


@dataclass(frozen=True)
class MemoryMatch:
    """Scored memory search result."""

    item: MemoryItem
    score: float
    match_type: str  # "hybrid", "vector", or "keyword"


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _normalize_category(category: str | None) -> str:
    value = (category or "fact").strip().lower()
    if value not in MEMORY_CATEGORIES:
        allowed = ", ".join(MEMORY_CATEGORIES)
        raise ValueError(f"Unsupported memory category '{category}'. Expected one of: {allowed}")
    return value


def _normalize_tags(tags: list[str] | None) -> list[str]:
    if not tags:
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in tags:
        t = str(raw).strip().lower()
        if t and t not in seen:
            seen.add(t)
            cleaned.append(t)
    return cleaned


def _tokenize(text: str) -> set[str]:
    raw = _TOKEN_RE.findall(text.lower())
    filtered = {tok for tok in raw if tok not in _STOPWORDS}
    return filtered if filtered else set(raw)


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    for x, y in zip(a, b):
        dot += x * y
        norm_a += x * x
        norm_b += y * y
    denom = math.sqrt(norm_a) * math.sqrt(norm_b)
    if denom == 0.0:
        return 0.0
    return dot / denom


def _keyword_score(query: str, item: MemoryItem) -> float:
    q_clean = query.strip().lower()
    if not q_clean:
        return 0.0
    haystack = " ".join(
        part for part in (item.content, item.summary or "", " ".join(item.tags or []), item.category) if part
    ).lower()
    if not haystack:
        return 0.0

    q_tokens = _tokenize(q_clean)
    h_tokens = _tokenize(haystack)
    overlap = len(q_tokens & h_tokens) / max(len(q_tokens), 1) if q_tokens else 0.0
    phrase_bonus = 0.25 if q_clean in haystack else 0.0
    return min(1.0, overlap + phrase_bonus)


async def _embed_text(
    gateway: Any | None,
    text: str,
    *,
    input_type: str,
) -> tuple[list[float] | None, str | None]:
    """Request an embedding via app.gateway, returning (None, None) on failure."""
    if gateway is None or not text.strip():
        return None, None
    try:
        res = await gateway.embed([text], model="embed", input_type=input_type)
        vectors = getattr(res, "vectors", None) or []
        if vectors and isinstance(vectors[0], list) and len(vectors[0]) > 0:
            vec = [float(v) for v in vectors[0]]
            model_name = getattr(res, "model", None) or "embed"
            return vec, str(model_name)
    except Exception as exc:
        logger.warning("Memory embedding failed; falling back to keyword search: %s", exc)
    return None, None


async def remember_memory(
    session: AsyncSession,
    user_id: str,
    content: str,
    *,
    category: str = "fact",
    summary: str | None = None,
    tags: list[str] | None = None,
    source: str = "agent",
    confidence: float = 1.0,
    pinned: bool = False,
    extra: dict[str, Any] | None = None,
    deduplicate: bool = True,
    gateway: Any | None = None,
) -> MemoryItem:
    """Create a user memory, or update an identical active record if deduplicating."""
    clean_content = content.strip()
    if not clean_content:
        raise ValueError("Memory content cannot be empty.")
    norm_category = _normalize_category(category)
    norm_tags = _normalize_tags(tags)
    clamped_conf = max(0.0, min(1.0, float(confidence)))

    if deduplicate:
        stmt = select(MemoryItem).where(
            MemoryItem.user_id == user_id,
            MemoryItem.category == norm_category,
        )
        existing_rows = list((await session.execute(stmt)).scalars().all())
        target_key = clean_content.casefold()
        for existing in existing_rows:
            if existing.content.strip().casefold() == target_key:
                existing.summary = summary if summary is not None else existing.summary
                existing.tags = _normalize_tags((existing.tags or []) + norm_tags)
                existing.confidence = max(existing.confidence, clamped_conf)
                existing.pinned = existing.pinned or pinned
                if extra:
                    merged = dict(existing.extra or {})
                    merged.update(extra)
                    existing.extra = merged
                if existing.embedding is None and gateway is not None:
                    vec, model_name = await _embed_text(gateway, clean_content, input_type="passage")
                    existing.embedding = vec
                    existing.embedding_model = model_name
                existing.updated_at = utcnow()
                await session.commit()
                await session.refresh(existing)
                return existing

    vec, model_name = await _embed_text(gateway, clean_content, input_type="passage")
    now = utcnow()
    item = MemoryItem(
        user_id=user_id,
        category=norm_category,
        content=clean_content,
        summary=summary.strip() if summary else None,
        tags=norm_tags,
        source=source.strip() or "agent",
        confidence=clamped_conf,
        pinned=bool(pinned),
        embedding=vec,
        embedding_model=model_name,
        extra=dict(extra or {}),
        created_at=now,
        updated_at=now,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return item


async def get_memory(session: AsyncSession, user_id: str, memory_id: str) -> MemoryItem | None:
    """Fetch a single memory owned by user_id."""
    stmt = select(MemoryItem).where(MemoryItem.user_id == user_id, MemoryItem.id == memory_id)
    return (await session.execute(stmt)).scalars().first()


async def list_memories(
    session: AsyncSession,
    user_id: str,
    *,
    category: str | None = None,
    tag: str | None = None,
    pinned: bool | None = None,
    query: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[MemoryItem]:
    """List user memories with portable filtering suitable for both SQLite and Postgres."""
    stmt = select(MemoryItem).where(MemoryItem.user_id == user_id)
    if category is not None:
        stmt = stmt.where(MemoryItem.category == _normalize_category(category))
    if pinned is not None:
        stmt = stmt.where(MemoryItem.pinned == pinned)
    stmt = stmt.order_by(MemoryItem.pinned.desc(), MemoryItem.updated_at.desc())

    rows = list((await session.execute(stmt)).scalars().all())
    norm_tag = tag.strip().lower() if tag else None
    q_lower = query.strip().lower() if query else None

    filtered: list[MemoryItem] = []
    for row in rows:
        if norm_tag and norm_tag not in (row.tags or []):
            continue
        if q_lower:
            haystack = " ".join(
                part for part in (row.content, row.summary or "", " ".join(row.tags or [])) if part
            ).lower()
            if q_lower not in haystack:
                continue
        filtered.append(row)

    start = max(0, offset)
    end = start + max(1, limit)
    return filtered[start:end]


async def update_memory(
    session: AsyncSession,
    user_id: str,
    memory_id: str,
    *,
    content: str | None = None,
    category: str | None = None,
    summary: str | None = None,
    tags: list[str] | None = None,
    confidence: float | None = None,
    pinned: bool | None = None,
    extra: dict[str, Any] | None = None,
    gateway: Any | None = None,
) -> MemoryItem | None:
    """Edit an existing user memory; re-embeds if content changes."""
    item = await get_memory(session, user_id, memory_id)
    if item is None:
        return None

    content_changed = False
    if content is not None:
        clean = content.strip()
        if not clean:
            raise ValueError("Memory content cannot be empty.")
        if clean != item.content:
            item.content = clean
            content_changed = True
    if category is not None:
        item.category = _normalize_category(category)
    if summary is not None:
        item.summary = summary.strip() or None
    if tags is not None:
        item.tags = _normalize_tags(tags)
    if confidence is not None:
        item.confidence = max(0.0, min(1.0, float(confidence)))
    if pinned is not None:
        item.pinned = bool(pinned)
    if extra is not None:
        item.extra = dict(extra)

    if content_changed:
        vec, model_name = await _embed_text(gateway, item.content, input_type="passage")
        item.embedding = vec
        item.embedding_model = model_name

    item.updated_at = utcnow()
    await session.commit()
    await session.refresh(item)
    return item


async def delete_memory(session: AsyncSession, user_id: str, memory_id: str) -> bool:
    """Delete a single user memory by ID. Returns True if a row was deleted."""
    stmt = delete(MemoryItem).where(MemoryItem.user_id == user_id, MemoryItem.id == memory_id)
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def delete_all_memories(
    session: AsyncSession,
    user_id: str,
    *,
    category: str | None = None,
) -> int:
    """Delete all memories (or all in a category) owned by user_id."""
    stmt = delete(MemoryItem).where(MemoryItem.user_id == user_id)
    if category is not None:
        stmt = stmt.where(MemoryItem.category == _normalize_category(category))
    res = await session.execute(stmt)
    if category is None:
        try:
            from steer.usage.service import reset_user_usage

            await reset_user_usage(session, user_id, clear_pins=True)
        except Exception:  # noqa: BLE001
            pass
    await session.commit()
    return int(res.rowcount or 0)


async def recall_memories(
    session: AsyncSession,
    user_id: str,
    query: str,
    *,
    category: str | None = None,
    limit: int = 8,
    min_score: float = 0.05,
    gateway: Any | None = None,
    touch_accessed: bool = True,
) -> list[MemoryMatch]:
    """Search user memories in Python using embeddings with automatic keyword fallback."""
    stmt = select(MemoryItem).where(MemoryItem.user_id == user_id)
    if category is not None:
        stmt = stmt.where(MemoryItem.category == _normalize_category(category))
    rows = list((await session.execute(stmt)).scalars().all())
    if not rows:
        return []

    has_vectors = any(bool(r.embedding) for r in rows)
    query_vec: list[float] | None = None
    if has_vectors and query.strip():
        query_vec, _ = await _embed_text(gateway, query, input_type="query")

    matches: list[MemoryMatch] = []
    for item in rows:
        kw = _keyword_score(query, item)
        if query_vec and item.embedding and len(query_vec) == len(item.embedding):
            vec_sim = max(0.0, _cosine_similarity(query_vec, item.embedding))
            score = 0.8 * vec_sim + 0.2 * kw
            match_type = "hybrid" if kw > 0 else "vector"
        else:
            score = kw
            match_type = "keyword"

        if item.pinned and score > 0.0:
            score = min(1.0, score + 0.05)

        if score >= min_score:
            matches.append(MemoryMatch(item=item, score=round(score, 4), match_type=match_type))

    matches.sort(
        key=lambda m: (
            m.score,
            m.item.pinned,
            m.item.confidence,
            (_as_utc(m.item.updated_at) or datetime.min.replace(tzinfo=timezone.utc)),
        ),
        reverse=True,
    )
    top = matches[: max(1, limit)]

    if touch_accessed and top:
        now = utcnow()
        for m in top:
            m.item.last_accessed_at = now
        await session.commit()

    return top


async def build_memory_context(
    session: AsyncSession,
    user_id: str,
    query: str,
    *,
    gateway: Any | None = None,
    limit: int = 8,
    max_chars: int = 2000,
) -> str | None:
    """Format relevant and pinned memories into an injection block for the agent runtime."""
    recalled = await recall_memories(
        session,
        user_id,
        query,
        limit=limit,
        min_score=0.1,
        gateway=gateway,
        touch_accessed=False,
    )
    chosen: list[MemoryItem] = [m.item for m in recalled]
    seen_ids = {item.id for item in chosen}

    if len(chosen) < limit:
        pinned_items = await list_memories(session, user_id, pinned=True, limit=limit)
        for p in pinned_items:
            if p.id not in seen_ids:
                chosen.append(p)
                seen_ids.add(p.id)
            if len(chosen) >= limit:
                break

    if not chosen:
        return None

    lines = ["Known about this user:"]
    total = len(lines[0])
    for item in chosen:
        tag_str = f" ({', '.join(item.tags)})" if item.tags else ""
        line = f"- [{item.category}] {item.content}{tag_str}"
        if total + len(line) + 1 > max_chars:
            break
        lines.append(line)
        total += len(line) + 1

    return "\n".join(lines) if len(lines) > 1 else None
