"""Scheduler business logic: cron computation, DB priority queue, retries, and worker loop."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone, tzinfo
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from croniter import croniter
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from steer.db import utcnow
from steer.scheduler.models import LANE_RANK, LANES, QueuedJob, ScheduledCron

logger = logging.getLogger(__name__)

JobHandler = Callable[[AsyncSession, QueuedJob, Any], Awaitable[dict[str, Any] | None]]

MAX_SCHEDULES_PER_USER = 50
MIN_AGENT_INTERVAL_MINUTES = 15
MIN_SCHEDULE_INTERVAL_MINUTES = 5
DEFAULT_JOB_TIMEOUT_S = 600.0
DEFAULT_HEARTBEAT_INTERVAL_S = 60.0


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def resolve_timezone(tz_name: str | None) -> tzinfo:
    """Resolve a timezone name cleanly, supporting UTC everywhere."""
    clean = (tz_name or "UTC").strip()
    if clean.upper() in ("UTC", "ETC/UTC", "Z"):
        return timezone.utc
    try:
        return ZoneInfo(clean)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"Unknown or unavailable timezone '{clean}'") from exc


def validate_cron_expr(cron_expr: str) -> str:
    clean = " ".join(cron_expr.split())
    fields = clean.split(" ") if clean else []
    if len(fields) != 5 or not croniter.is_valid(clean):
        raise ValueError(f"Invalid cron expression: '{cron_expr}'. Expected a standard 5-field cron.")
    return clean


def validate_schedule_cadence(cron_expr: str, kind: str) -> str:
    """Enforce 5-field cron syntax and minimum firing intervals per job kind."""
    clean = validate_cron_expr(cron_expr)
    min_minutes = (
        MIN_AGENT_INTERVAL_MINUTES if kind.strip() == "agent.run" else MIN_SCHEDULE_INTERVAL_MINUTES
    )
    base = datetime(2026, 1, 1, 0, 0, tzinfo=timezone.utc)
    it = croniter(clean, base)
    prev = it.get_next(datetime)
    for _ in range(24):
        nxt = it.get_next(datetime)
        if (nxt - prev).total_seconds() < min_minutes * 60:
            raise ValueError(
                f"Schedule cadence for '{kind.strip()}' is too frequent; minimum interval is {min_minutes} minutes."
            )
        prev = nxt
    return clean


def normalize_lane(lane: str | None) -> str:
    clean = (lane or "background").strip().lower()
    if clean not in LANES:
        raise ValueError(f"Unsupported scheduler lane '{lane}'. Expected one of: {', '.join(LANES)}")
    return clean


def compute_next_run(cron_expr: str, tz_name: str = "UTC", *, after_utc: datetime | None = None) -> datetime:
    """Compute the next UTC occurrence for cron_expr in the given user timezone."""
    clean_expr = validate_cron_expr(cron_expr)
    tz = resolve_timezone(tz_name)
    base_utc = _as_utc(after_utc) or utcnow()
    local_base = base_utc.astimezone(tz)
    next_local = croniter(clean_expr, local_base).get_next(datetime)
    if next_local.tzinfo is None:
        next_local = next_local.replace(tzinfo=tz)
    return next_local.astimezone(timezone.utc)


def compute_backoff_seconds(attempts: int, *, base_delay_s: float = 5.0, max_delay_s: float = 900.0) -> float:
    exponent = max(0, attempts - 1)
    return float(min(max_delay_s, base_delay_s * (2**exponent)))


# Job kinds that sweep EVERY user unless told "user_only" (flush everyone's notifications, run everyone's night shift).
# When a person schedules one it is always narrowed to their own account, so it can never trigger other people's
# phones or return other people's data. Only the server itself may run the everyone-sweep.
SYSTEM_KINDS = frozenset({"calendar.leave_now", "nightshift.tick", "notifications.flush", "shop.watchers", "watchers.check"})
# Payload switches that widen a job beyond its owner; removed from anything a person schedules.
_WIDENING_KEYS = ("all_users", "user_id", "user_ids")


def _guard_user_job(kind: str, payload: dict[str, Any] | None, *, system: bool) -> dict[str, Any]:
    clean = dict(payload or {})
    if not system:
        for key in _WIDENING_KEYS:
            clean.pop(key, None)
        if kind in SYSTEM_KINDS:
            clean["user_only"] = True
    return clean


def sweeps_everyone(kind: str, payload: Any) -> bool:
    """True when a queued job would act on every account rather than its owner's."""
    if kind not in SYSTEM_KINDS:
        return False
    p = payload if isinstance(payload, dict) else {}
    return not p.get("user_only") or bool(p.get("all_users"))


async def create_schedule(
    session: AsyncSession,
    user_id: str,
    name: str,
    kind: str,
    cron_expr: str,
    *,
    timezone_name: str = "UTC",
    lane: str = "background",
    payload: dict[str, Any] | None = None,
    enabled: bool = True,
    max_attempts: int = 3,
    now: datetime | None = None,
    registered_kinds: set[str] | list[str] | tuple[str, ...] | None = None,
    system: bool = False,
) -> ScheduledCron:
    """Create a recurring per-user cron schedule."""
    clean_name = name.strip()
    clean_kind = kind.strip()
    payload = _guard_user_job(clean_kind, payload, system=system)
    if not clean_name or not clean_kind:
        raise ValueError("Schedule name and job kind cannot be empty.")
    if registered_kinds is not None and clean_kind not in registered_kinds:
        raise ValueError(
            f"Unknown job kind '{clean_kind}'. Allowed kinds: {', '.join(sorted(registered_kinds))}"
        )
    existing_count = await session.scalar(
        select(func.count()).select_from(ScheduledCron).where(ScheduledCron.user_id == user_id)
    )
    if (existing_count or 0) >= MAX_SCHEDULES_PER_USER:
        raise ValueError(f"Maximum of {MAX_SCHEDULES_PER_USER} schedules per user reached.")
    clean_lane = normalize_lane(lane)
    clean_expr = validate_schedule_cadence(cron_expr, clean_kind)
    resolve_timezone(timezone_name)
    ref_now = _as_utc(now) or utcnow()
    next_run = compute_next_run(clean_expr, timezone_name, after_utc=ref_now)

    schedule = ScheduledCron(
        user_id=user_id,
        name=clean_name,
        kind=clean_kind,
        cron_expr=clean_expr,
        timezone=timezone_name.strip() or "UTC",
        lane=clean_lane,
        payload=dict(payload or {}),
        enabled=bool(enabled),
        next_run_at=next_run,
        max_attempts=max(1, int(max_attempts)),
        created_at=ref_now,
        updated_at=ref_now,
    )
    session.add(schedule)
    await session.commit()
    await session.refresh(schedule)
    return schedule


async def get_schedule(session: AsyncSession, user_id: str, schedule_id: str) -> ScheduledCron | None:
    stmt = select(ScheduledCron).where(ScheduledCron.user_id == user_id, ScheduledCron.id == schedule_id)
    return (await session.execute(stmt)).scalars().first()


async def list_schedules(
    session: AsyncSession,
    user_id: str,
    *,
    enabled: bool | None = None,
    kind: str | None = None,
) -> list[ScheduledCron]:
    stmt = select(ScheduledCron).where(ScheduledCron.user_id == user_id)
    if enabled is not None:
        stmt = stmt.where(ScheduledCron.enabled == enabled)
    if kind is not None:
        stmt = stmt.where(ScheduledCron.kind == kind.strip())
    stmt = stmt.order_by(ScheduledCron.next_run_at.asc())
    return list((await session.execute(stmt)).scalars().all())


async def update_schedule(
    session: AsyncSession,
    user_id: str,
    schedule_id: str,
    *,
    name: str | None = None,
    cron_expr: str | None = None,
    timezone_name: str | None = None,
    lane: str | None = None,
    payload: dict[str, Any] | None = None,
    enabled: bool | None = None,
    max_attempts: int | None = None,
    now: datetime | None = None,
) -> ScheduledCron | None:
    schedule = await get_schedule(session, user_id, schedule_id)
    if schedule is None:
        return None

    recompute = False
    if name is not None:
        clean = name.strip()
        if not clean:
            raise ValueError("Schedule name cannot be empty.")
        schedule.name = clean
    if cron_expr is not None:
        schedule.cron_expr = validate_schedule_cadence(cron_expr, schedule.kind)
        recompute = True
    if timezone_name is not None:
        resolve_timezone(timezone_name)
        schedule.timezone = timezone_name.strip() or "UTC"
        recompute = True
    if lane is not None:
        schedule.lane = normalize_lane(lane)
    if payload is not None:
        schedule.payload = dict(payload)
    if enabled is not None:
        if enabled and not schedule.enabled:
            recompute = True
        schedule.enabled = bool(enabled)
    if max_attempts is not None:
        schedule.max_attempts = max(1, int(max_attempts))

    ref_now = _as_utc(now) or utcnow()
    if recompute:
        schedule.next_run_at = compute_next_run(schedule.cron_expr, schedule.timezone, after_utc=ref_now)
    schedule.updated_at = ref_now

    await session.commit()
    await session.refresh(schedule)
    return schedule


async def delete_schedule(session: AsyncSession, user_id: str, schedule_id: str) -> bool:
    stmt = delete(ScheduledCron).where(ScheduledCron.user_id == user_id, ScheduledCron.id == schedule_id)
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def enqueue_job(
    session: AsyncSession,
    user_id: str,
    kind: str,
    *,
    lane: str = "background",
    payload: dict[str, Any] | None = None,
    run_at: datetime | None = None,
    max_attempts: int = 3,
    schedule_id: str | None = None,
    idempotency_key: str | None = None,
    system: bool = False,
) -> QueuedJob:
    """Enqueue a persistent DB job, honoring idempotency_key when provided."""
    clean_kind = kind.strip()
    payload = _guard_user_job(clean_kind, payload, system=system)
    if not clean_kind:
        raise ValueError("Job kind cannot be empty.")
    clean_lane = normalize_lane(lane)

    if idempotency_key:
        existing_stmt = select(QueuedJob).where(
            QueuedJob.user_id == user_id,
            QueuedJob.idempotency_key == idempotency_key,
        )
        existing = (await session.execute(existing_stmt)).scalars().first()
        if existing is not None:
            return existing

    now = utcnow()
    due_at = _as_utc(run_at) or now
    job = QueuedJob(
        user_id=user_id,
        schedule_id=schedule_id,
        kind=clean_kind,
        lane=clean_lane,
        priority_rank=LANE_RANK[clean_lane],
        status="pending",
        payload=dict(payload or {}),
        idempotency_key=idempotency_key,
        run_at=due_at,
        max_attempts=max(1, int(max_attempts)),
        created_at=now,
        updated_at=now,
    )
    session.add(job)
    await session.commit()
    await session.refresh(job)
    return job


async def list_jobs(
    session: AsyncSession,
    user_id: str,
    *,
    status: str | None = None,
    lane: str | None = None,
    kind: str | None = None,
    limit: int = 50,
) -> list[QueuedJob]:
    stmt = select(QueuedJob).where(QueuedJob.user_id == user_id)
    if status is not None:
        stmt = stmt.where(QueuedJob.status == status.strip().lower())
    if lane is not None:
        stmt = stmt.where(QueuedJob.lane == normalize_lane(lane))
    if kind is not None:
        stmt = stmt.where(QueuedJob.kind == kind.strip())
    stmt = stmt.order_by(QueuedJob.priority_rank.asc(), QueuedJob.run_at.asc()).limit(max(1, limit))
    return list((await session.execute(stmt)).scalars().all())


async def cancel_job(session: AsyncSession, user_id: str, job_id: str) -> bool:
    stmt = (
        update(QueuedJob)
        .where(QueuedJob.user_id == user_id, QueuedJob.id == job_id, QueuedJob.status == "pending")
        .values(status="cancelled", finished_at=utcnow(), updated_at=utcnow())
    )
    res = await session.execute(stmt)
    await session.commit()
    return (res.rowcount or 0) > 0


async def enqueue_due_crons(session: AsyncSession, *, now: datetime | None = None) -> list[QueuedJob]:
    """Advance any due enabled cron schedules and enqueue one job per due schedule."""
    ref_now = _as_utc(now) or utcnow()
    stmt = (
        select(ScheduledCron)
        .where(ScheduledCron.enabled.is_(True), ScheduledCron.next_run_at <= ref_now)
        .order_by(ScheduledCron.next_run_at.asc())
    )
    due = list((await session.execute(stmt)).scalars().all())
    created: list[QueuedJob] = []

    for sched in due:
        due_ts = _as_utc(sched.next_run_at) or ref_now
        idem = f"cron:{sched.id}:{due_ts.isoformat()}"
        sched.last_run_at = ref_now
        sched.next_run_at = compute_next_run(sched.cron_expr, sched.timezone, after_utc=ref_now)
        sched.updated_at = ref_now

        existing = (
            await session.execute(
                select(QueuedJob).where(QueuedJob.user_id == sched.user_id, QueuedJob.idempotency_key == idem)
            )
        ).scalars().first()
        if existing is not None:
            continue

        job = QueuedJob(
            user_id=sched.user_id,
            schedule_id=sched.id,
            kind=sched.kind,
            lane=sched.lane,
            priority_rank=LANE_RANK[normalize_lane(sched.lane)],
            status="pending",
            payload=dict(sched.payload or {}),
            idempotency_key=idem,
            run_at=ref_now,
            max_attempts=sched.max_attempts,
            created_at=ref_now,
            updated_at=ref_now,
        )
        session.add(job)
        created.append(job)

    if due:
        await session.commit()
    return created


async def claim_next_job(session: AsyncSession, *, now: datetime | None = None) -> QueuedJob | None:
    """Atomically claim the highest-priority due pending job (interactive before background)."""
    ref_now = _as_utc(now) or utcnow()
    for _ in range(3):
        candidate_stmt = (
            select(QueuedJob)
            .where(QueuedJob.status == "pending", QueuedJob.run_at <= ref_now)
            .order_by(QueuedJob.priority_rank.asc(), QueuedJob.run_at.asc(), QueuedJob.created_at.asc())
            .limit(1)
        )
        candidate = (await session.execute(candidate_stmt)).scalars().first()
        if candidate is None:
            return None

        claim_stmt = (
            update(QueuedJob)
            .where(QueuedJob.id == candidate.id, QueuedJob.status == "pending")
            .values(
                status="running",
                locked_at=ref_now,
                attempts=QueuedJob.attempts + 1,
                updated_at=ref_now,
            )
        )
        res = await session.execute(claim_stmt)
        await session.commit()
        if (res.rowcount or 0) == 1:
            await session.refresh(candidate)
            return candidate
    return None


async def requeue_stale_jobs(
    session: AsyncSession,
    *,
    stale_after_s: float = 900.0,
    now: datetime | None = None,
) -> int:
    """Recover jobs stuck in 'running' after a worker crash."""
    ref_now = _as_utc(now) or utcnow()
    cutoff = ref_now - timedelta(seconds=stale_after_s)
    stmt = (
        update(QueuedJob)
        .where(QueuedJob.status == "running", QueuedJob.locked_at.is_not(None), QueuedJob.locked_at < cutoff)
        .values(status="pending", locked_at=None, last_error="Recovered stale lock", updated_at=ref_now)
    )
    res = await session.execute(stmt)
    await session.commit()
    return int(res.rowcount or 0)


class SchedulerEngine:
    """Coordinates job kind handlers, cron enqueuing, and the background worker loop."""

    def __init__(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        *,
        app: Any | None = None,
        poll_interval_s: float = 2.0,
        base_backoff_s: float = 5.0,
        max_backoff_s: float = 900.0,
        job_timeout_s: float = DEFAULT_JOB_TIMEOUT_S,
        heartbeat_interval_s: float = DEFAULT_HEARTBEAT_INTERVAL_S,
    ) -> None:
        self.session_factory = session_factory
        self.app = app
        self.poll_interval_s = poll_interval_s
        self.base_backoff_s = base_backoff_s
        self.max_backoff_s = max_backoff_s
        self.job_timeout_s = job_timeout_s
        self.heartbeat_interval_s = heartbeat_interval_s
        self._handlers: dict[str, JobHandler] = {}
        self._stop_event: asyncio.Event | None = None
        self._task: asyncio.Task[None] | None = None

    def register_job_kind(self, name: str, handler: JobHandler) -> None:
        """Register an async handler for a named job kind."""
        clean = name.strip()
        if not clean:
            raise ValueError("Job kind name cannot be empty.")
        self._handlers[clean] = handler

    def list_job_kinds(self) -> list[str]:
        return sorted(self._handlers.keys())

    async def process_one(self, *, now: datetime | None = None) -> bool:
        """Claim and execute at most one due job. Returns True if a job was processed."""
        async with self.session_factory() as claim_session:
            claimed = await claim_next_job(claim_session, now=now)
            if claimed is None:
                return False
            job_id = claimed.id
            job_kind = claimed.kind
            job_snapshot = QueuedJob(
                id=claimed.id,
                user_id=claimed.user_id,
                schedule_id=claimed.schedule_id,
                kind=claimed.kind,
                lane=claimed.lane,
                priority_rank=claimed.priority_rank,
                status=claimed.status,
                payload=dict(claimed.payload or {}),
                idempotency_key=claimed.idempotency_key,
                run_at=claimed.run_at,
                locked_at=claimed.locked_at,
                attempts=claimed.attempts,
                max_attempts=claimed.max_attempts,
            )

        handler = self._handlers.get(job_kind)
        if sweeps_everyone(job_kind, getattr(job_snapshot, "payload", None)) and not getattr(self, "allow_system_jobs", False):
            # a server-wide job sitting in the queue was put there by an account (only possible before this check):
            # never run it, so it cannot reach other people's phones or data
            await self._mark_failure_by_id(job_id, f"'{job_kind}' is a server job and cannot run from an account", retryable=False, now=now)
            return True
        if handler is None:
            await self._mark_failure_by_id(
                job_id,
                f"No registered handler for job kind '{job_kind}'",
                retryable=False,
                now=now,
            )
            return True

        async def _heartbeat() -> None:
            while True:
                await asyncio.sleep(max(0.05, self.heartbeat_interval_s))
                try:
                    async with self.session_factory() as hb_session:
                        hb_now = utcnow()
                        await hb_session.execute(
                            update(QueuedJob)
                            .where(QueuedJob.id == job_id, QueuedJob.status == "running")
                            .values(locked_at=hb_now, updated_at=hb_now)
                        )
                        await hb_session.commit()
                except Exception:
                    logger.debug("Heartbeat update skipped for job %s", job_id, exc_info=True)

        hb_task = asyncio.create_task(_heartbeat())
        try:
            async with self.session_factory() as handler_session:
                result = await asyncio.wait_for(
                    handler(handler_session, job_snapshot, self.app),
                    timeout=self.job_timeout_s,
                )
        except TimeoutError:
            logger.warning("Scheduled job %s (%s) timed out after %.1fs", job_id, job_kind, self.job_timeout_s)
            await self._mark_failure_by_id(
                job_id,
                f"Job timed out after {self.job_timeout_s:.1f}s",
                retryable=True,
                now=now,
            )
            return True
        except Exception as exc:
            logger.exception("Scheduled job %s (%s) failed", job_id, job_kind)
            await self._mark_failure_by_id(job_id, str(exc), retryable=True, now=now)
            return True
        finally:
            hb_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await hb_task

        ref_now = _as_utc(now) or utcnow()
        clean_result = dict(result) if isinstance(result, dict) else {"output": result}
        async with self.session_factory() as done_session:
            fresh = (await done_session.execute(select(QueuedJob).where(QueuedJob.id == job_id))).scalars().first()
            if fresh is not None:
                fresh.status = "succeeded"
                fresh.result = clean_result
                fresh.locked_at = None
                fresh.finished_at = ref_now
                fresh.updated_at = ref_now
                await done_session.commit()
        return True

    async def _mark_failure_by_id(
        self,
        job_id: str,
        error: str,
        *,
        retryable: bool,
        now: datetime | None = None,
    ) -> None:
        async with self.session_factory() as session:
            job = (await session.execute(select(QueuedJob).where(QueuedJob.id == job_id))).scalars().first()
            if job is not None:
                await self._mark_failure(session, job, error, retryable=retryable, now=now)

    async def _mark_failure(
        self,
        session: AsyncSession,
        job: QueuedJob,
        error: str,
        *,
        retryable: bool,
        now: datetime | None = None,
    ) -> None:
        ref_now = _as_utc(now) or utcnow()
        job.last_error = error[:2000]
        job.locked_at = None
        job.updated_at = ref_now
        if retryable and job.attempts < job.max_attempts:
            delay = compute_backoff_seconds(
                job.attempts,
                base_delay_s=self.base_backoff_s,
                max_delay_s=self.max_backoff_s,
            )
            job.status = "pending"
            job.run_at = ref_now + timedelta(seconds=delay)
        else:
            job.status = "failed"
            job.finished_at = ref_now
        await session.commit()

    async def tick(self, *, now: datetime | None = None, max_jobs: int = 20) -> int:
        """Enqueue due crons and execute up to max_jobs ready items."""
        async with self.session_factory() as session:
            await requeue_stale_jobs(session, now=now)
            await enqueue_due_crons(session, now=now)

        processed = 0
        for _ in range(max_jobs):
            did_work = await self.process_one(now=now)
            if not did_work:
                break
            processed += 1
        return processed

    async def _loop(self) -> None:
        assert self._stop_event is not None
        while not self._stop_event.is_set():
            try:
                await self.tick()
            except Exception:
                logger.exception("Scheduler worker loop iteration failed")
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=self.poll_interval_s)
            except asyncio.TimeoutError:
                pass

    async def start(self) -> None:
        """Start the background worker loop."""
        if self._task is not None and not self._task.done():
            return
        self._stop_event = asyncio.Event()
        self._task = asyncio.create_task(self._loop(), name="steer-scheduler-loop")

    async def stop(self) -> None:
        """Stop the background worker loop gracefully."""
        if self._stop_event is not None:
            self._stop_event.set()
        if self._task is not None:
            try:
                await asyncio.wait_for(self._task, timeout=5.0)
            except asyncio.TimeoutError:
                self._task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await self._task
            self._task = None
