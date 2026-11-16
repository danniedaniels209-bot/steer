"""The approval queue: consequential actions wait here until the user approves or rejects them."""

from __future__ import annotations

import json

from sqlalchemy import select, update

from steer.db import utcnow

from .models import ActivityEntry, ApprovalRequest
from .runtime import AgentRuntime, execute_tool
from .tools import ToolInputError


class ApprovalError(Exception):
    pass


class ApprovalInvalid(ApprovalError):
    """The user's edited arguments are not valid for this tool. Nothing was claimed or executed."""


class ApprovalService:
    def __init__(self, runtime: AgentRuntime) -> None:
        self.runtime = runtime
        self._listeners: list = []

    def add_listener(self, callback) -> None:
        """callback(user_id, approval, decision) with decision in approved | edited | rejected | failed.
        Called after the decision is stored. Errors in listeners never affect the decision."""
        self._listeners.append(callback)

    async def _notify(self, user_id: str, approval, decision: str) -> None:
        for cb in list(self._listeners):
            try:
                await cb(user_id, approval, decision)
            except Exception:  # noqa: BLE001 - listeners are best-effort
                pass

    async def list(self, user_id: str, status: str | None = "pending", limit: int = 50) -> list[ApprovalRequest]:
        async with self.runtime.session_factory() as s:
            q = select(ApprovalRequest).where(ApprovalRequest.user_id == user_id)
            if status:
                q = q.where(ApprovalRequest.status == status)
            q = q.order_by(ApprovalRequest.created_at.desc()).limit(limit)
            return list((await s.scalars(q)).all())

    async def _claim(self, user_id: str, approval_id: str, new_status: str, note: str | None, arguments: dict | None = None) -> ApprovalRequest:
        """Atomic compare-and-swap: only one caller can move pending -> decided, even under concurrency.
        Edited arguments (if any) are written in the same UPDATE, so the claimed row and its arguments always match."""
        values = {"status": new_status, "decision_note": note, "decided_at": utcnow()}
        if arguments is not None:
            values["arguments"] = arguments
        async with self.runtime.session_factory() as s:
            result = await s.execute(
                update(ApprovalRequest)
                .where(ApprovalRequest.id == approval_id, ApprovalRequest.user_id == user_id, ApprovalRequest.status == "pending")
                .values(**values)
            )
            await s.commit()
            req = await s.get(ApprovalRequest, approval_id)
            if req is None or req.user_id != user_id:
                raise ApprovalError("approval request not found")
            if result.rowcount != 1:
                raise ApprovalError(f"approval request is already {req.status}")
            return req

    async def _validated_edit(self, user_id: str, approval_id: str, edits: dict) -> tuple[dict, dict]:
        """Merge the user's edits over the stored arguments and validate them against the tool schema."""
        if not isinstance(edits, dict):
            raise ApprovalInvalid("arguments must be an object")
        async with self.runtime.session_factory() as s:
            req = await s.get(ApprovalRequest, approval_id)
            if req is None or req.user_id != user_id:
                raise ApprovalError("approval request not found")
            if req.status != "pending":
                raise ApprovalError(f"approval request is already {req.status}")
            original = dict(req.arguments or {})
            tool_name = req.tool_name
        tool = self.runtime.registry.get(tool_name)
        if tool is None:
            raise ApprovalInvalid(f"tool '{tool_name}' no longer exists")
        schema = tool.parameters or {}
        props = schema.get("properties") or {}
        if props and not schema.get("additionalProperties", False):
            unknown = sorted(k for k in edits if k not in props)
            if unknown:
                raise ApprovalInvalid(f"unknown argument(s) for {tool_name}: {', '.join(unknown)}")
        merged = {**original, **edits}
        try:
            tool.validate(merged)
        except ToolInputError as exc:
            raise ApprovalInvalid(str(exc)) from exc
        try:
            json.dumps(merged)
        except (TypeError, ValueError) as exc:
            raise ApprovalInvalid("arguments must be plain JSON values") from exc
        return merged, original

    async def approve(self, user_id: str, approval_id: str, note: str | None = None, arguments: dict | None = None) -> ApprovalRequest:
        """Approve and run. `arguments` (optional) are the user's edits, merged over the agent's proposal."""
        original = None
        if arguments:
            arguments, original = await self._validated_edit(user_id, approval_id, arguments)
        # "executing" (not "approved") until the outcome is stored, so an interruption is visible and recoverable.
        req = await self._claim(user_id, approval_id, "executing", note, arguments if original is not None else None)
        tool = self.runtime.registry.get(req.tool_name)
        if tool is None:
            result, status = {"error": f"tool '{req.tool_name}' no longer exists"}, "failed"
        else:
            result = await execute_tool(self.runtime, tool, dict(req.arguments), user_id, req.run_id, "approval")
            status = "failed" if "error" in result else "executed"
        if original is not None:
            result = {**result, "edited_by_user": True, "original_arguments": original}
        async with self.runtime.session_factory() as s:
            req = await s.get(ApprovalRequest, approval_id)
            req.status, req.result = status, result
            s.add(
                ActivityEntry(
                    user_id=user_id,
                    run_id=req.run_id,
                    kind="approval_executed" if status == "executed" else "tool_failed",
                    summary=f"Approved: {req.summary}",
                    data={"approval_id": approval_id, "result": result},
                )
            )
            await s.commit()
        await self._notify(user_id, req, "edited" if original is not None else ("approved" if status == "executed" else "failed"))
        return req

    async def recover_interrupted(self, older_than_s: float = 600.0) -> int:
        """Approvals left "executing" by a crash or restart become "unknown": the action may or may not have happened,
        so they are never re-run automatically. They show in Recent with a plain explanation."""
        from datetime import timedelta

        cutoff = utcnow() - timedelta(seconds=older_than_s)
        async with self.runtime.session_factory() as s:
            res = await s.execute(
                update(ApprovalRequest)
                .where(ApprovalRequest.status == "executing", ApprovalRequest.decided_at < cutoff)
                .values(status="unknown", result={"error": "STEER was interrupted while doing this, so it may or may not have "
                                                           "happened. Check before trying again."})
            )
            await s.commit()
            return res.rowcount or 0

    async def reject(self, user_id: str, approval_id: str, note: str | None = None) -> ApprovalRequest:
        req = await self._claim(user_id, approval_id, "rejected", note)
        await self.runtime._log(user_id, req.run_id, "approval_rejected", f"Rejected: {req.summary}", {"approval_id": approval_id, "note": note})
        await self._notify(user_id, req, "rejected")
        return req
