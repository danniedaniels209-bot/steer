"""Support API.

Staff (signed in, workspace members):   /v1/support/...
Public web chat (no sign-in):          /pub/support/{public_key}/...
  Visitors get a random visitor token on start; only its hash is stored. Every public call is rate limited and,
  when the business lists allowed origins, only accepted from those websites.

Embedding on the business's own website (CORS): only for origins listed in the workspace's allowed_origins.
  Those get Access-Control-Allow-Origin on every public response (errors too) and a preflight answer
  (OPTIONS, methods GET/POST, headers Content-Type and X-Visitor-Token, no cookies or credentials).
  With an empty allowed_origins list nothing changes: any origin may call, but browsers on other websites can't
  read the answers, so the chat only works from STEER's own pages until the owner lists their site.
  Staff routes never get CORS headers.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from steer.api.deps import current_user, get_app, get_session

from . import service as s
from .models import SupportCustomer, SupportMember, SupportTicket, SupportWorkspace

CORS_METHODS = "GET, POST"
CORS_HEADERS = "Content-Type, X-Visitor-Token"


def _cors_headers(origin: str) -> dict[str, str]:
    return {"Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Methods": CORS_METHODS,
            "Access-Control-Allow-Headers": CORS_HEADERS, "Access-Control-Max-Age": "600"}


class _PublicCORSRoute(APIRoute):
    """Adds CORS headers when _public_ws approved the caller's Origin (request.state.cors_origin), errors included."""

    def get_route_handler(self):
        inner = super().get_route_handler()

        async def handler(request: Request) -> Response:
            try:
                resp = await inner(request)
            except HTTPException as exc:
                origin = getattr(request.state, "cors_origin", None)
                if not origin:
                    raise
                resp = JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)
            origin = getattr(request.state, "cors_origin", None)
            if origin:
                resp.headers.update(_cors_headers(origin))
            return resp

        return handler


router = APIRouter(tags=["support"], route_class=_PublicCORSRoute)


def _err(exc: s.SupportError) -> HTTPException:
    return HTTPException(exc.status, str(exc))


# ======================= staff =======================

class WorkspaceIn(BaseModel):
    name: str
    greeting: str | None = None
    tone: str | None = None
    language: str | None = None
    timezone: str | None = None
    hours: dict[str, list[list[str]]] | None = None
    ai_enabled: bool | None = None
    sensitive_topics: list[str] | None = None
    handoff_message: str | None = None
    closed_message: str | None = None
    allowed_origins: list[str] | None = None


class MemberIn(BaseModel):
    role: str


class KnowledgeIn(BaseModel):
    title: str
    content: str
    kind: str = "faq"
    tags: list[str] = Field(default_factory=list)


class ReplyIn(BaseModel):
    body: str
    internal: bool = False


@router.post("/v1/support/workspaces", status_code=201)
async def create_workspace(body: WorkspaceIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.create_workspace(db, user, body.model_dump(exclude_none=True))
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return {**ws.to_dict(), "role": "owner"}


@router.get("/v1/support/workspaces")
async def list_workspaces(db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    out = []
    for ws, role in await s.my_workspaces(db, user):
        out.append({**ws.to_dict(), "role": role, "waiting": await s.count_waiting(db, ws)})
    return out


@router.get("/v1/support/workspaces/{ws_id}")
async def get_workspace(ws_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    return {**ws.to_dict(), "role": await s.role_of(db, ws_id, user), "open_now": s.is_open(ws)}


@router.patch("/v1/support/workspaces/{ws_id}")
async def update_workspace(ws_id: str, data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_MANAGE)
        await s.apply_settings(ws, data, db, user)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return ws.to_dict()


@router.get("/v1/support/workspaces/{ws_id}/members")
async def members(ws_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    rows = (await db.scalars(select(SupportMember).where(SupportMember.workspace_id == ws_id))).all()
    return [{"user_id": m.user_id, "role": m.role} for m in rows]


@router.put("/v1/support/workspaces/{ws_id}/members/{member_id}")
async def set_member(ws_id: str, member_id: str, body: MemberIn, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_MANAGE)
        m = await s.set_member(db, ws, member_id, body.role)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return {"user_id": m.user_id, "role": m.role}


@router.post("/v1/support/workspaces/{ws_id}/invite/{answer}")
async def answer_invite(ws_id: str, answer: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    if answer not in ("accept", "decline"):
        raise HTTPException(404, "Not Found")
    try:
        m = await s.answer_invite(db, ws_id, user, answer == "accept")
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return {"workspace_id": ws_id, "role": m.role if m else None, "status": "joined" if m else "declined"}


@router.delete("/v1/support/workspaces/{ws_id}/members/{member_id}", status_code=204)
async def remove_member(ws_id: str, member_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_MANAGE)
        await s.remove_member(db, ws, member_id)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()


@router.get("/v1/support/workspaces/{ws_id}/knowledge")
async def knowledge(ws_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from .models import KnowledgeItem

    try:
        await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    rows = (await db.scalars(select(KnowledgeItem).where(KnowledgeItem.workspace_id == ws_id).order_by(KnowledgeItem.kind, KnowledgeItem.title))).all()
    return [k.to_dict() for k in rows]


@router.post("/v1/support/workspaces/{ws_id}/knowledge", status_code=201)
async def add_knowledge(ws_id: str, body: KnowledgeIn, app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_MANAGE)
        item = await s.add_knowledge(app, db, ws, body.model_dump())
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return item.to_dict()


@router.patch("/v1/support/workspaces/{ws_id}/knowledge/{item_id}")
async def update_knowledge(ws_id: str, item_id: str, data: dict[str, Any], app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_MANAGE)
        item = await s.update_knowledge(app, db, ws, item_id, data)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return item.to_dict()


@router.get("/v1/support/workspaces/{ws_id}/knowledge/search")
async def search_knowledge(ws_id: str, q: str, app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    """Preview what the AI would read for a customer question."""
    try:
        ws = await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    return [{**it.to_dict(), "score": round(sc, 3)} for it, sc in await s.search_knowledge(app, db, ws, q)]


@router.get("/v1/support/workspaces/{ws_id}/tickets")
async def tickets(ws_id: str, status: str | None = "waiting_staff,open,waiting_customer", assignee: str | None = None, limit: int = 50, before: str | None = None,
                  db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, set(s.ROLES))
        rows = await s.list_tickets(db, ws, status, assignee, limit, before)
    except s.SupportError as exc:
        raise _err(exc) from exc
    except ValueError as exc:
        raise HTTPException(422, "before must be an ISO date-time") from exc
    return [t.to_dict() for t in rows]


@router.get("/v1/support/workspaces/{ws_id}/tickets/{ticket_id}")
async def ticket(ws_id: str, ticket_id: str, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, set(s.ROLES))
        t = await s.get_ticket(db, ws, ticket_id)
    except s.SupportError as exc:
        raise _err(exc) from exc
    cust = await db.get(SupportCustomer, t.customer_id)
    return {**t.to_dict(), "customer": cust.to_dict() if cust else None, "messages": [m.to_dict() for m in await s.messages_of(db, t.id, include_notes=True)]}


@router.post("/v1/support/workspaces/{ws_id}/tickets/{ticket_id}/reply", status_code=201)
async def reply(ws_id: str, ticket_id: str, body: ReplyIn, app=Depends(get_app), db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_REPLY)
        t = await s.get_ticket(db, ws, ticket_id)
        msg = await s.staff_reply(db, ws, t, user, body.body, body.internal)
    except s.SupportError as exc:
        raise _err(exc) from exc
    delivered = True
    if not body.internal:
        delivered = await app.engines["support"].deliver(ws, t, msg)
        msg.meta = {**(msg.meta or {}), "delivered": delivered}
    await db.commit()
    return {**msg.to_dict(), "delivered": delivered}


@router.patch("/v1/support/workspaces/{ws_id}/tickets/{ticket_id}")
async def update_ticket(ws_id: str, ticket_id: str, data: dict[str, Any], db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, s.CAN_REPLY)
        t = await s.update_ticket(db, ws, await s.get_ticket(db, ws, ticket_id), data)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return t.to_dict()


@router.get("/v1/support/workspaces/{ws_id}/escalations")
async def escalations(ws_id: str, status: str = "active", db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    from .models import SupportEscalation

    try:
        await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    q = select(SupportEscalation).where(SupportEscalation.workspace_id == ws_id)
    if status != "all":
        q = q.where(SupportEscalation.status == status)
    return [e.to_dict() for e in (await db.scalars(q.order_by(SupportEscalation.created_at.desc()).limit(100))).all()]


@router.get("/v1/support/workspaces/{ws_id}/analytics")
async def analytics(ws_id: str, days: int = 30, db: AsyncSession = Depends(get_session), user: str = Depends(current_user)):
    try:
        ws = await s.require_role(db, ws_id, user, set(s.ROLES))
    except s.SupportError as exc:
        raise _err(exc) from exc
    since = datetime.now(timezone.utc) - timedelta(days=max(1, min(days, 365)))
    return {"days": days, **await s.analytics(db, ws, since)}


# ======================= public web chat =======================

class StartIn(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=200)


class CustomerMsgIn(BaseModel):
    text: str = Field(max_length=s.MAX_CUSTOMER_MSG)


class RatingIn(BaseModel):
    score: int
    comment: str | None = Field(default=None, max_length=500)


async def _public_ws(db: AsyncSession, public_key: str, request: Request) -> SupportWorkspace:
    ws = await db.scalar(select(SupportWorkspace).where(SupportWorkspace.public_key == public_key))
    if ws is None:
        raise HTTPException(404, "not found")
    origin = request.headers.get("origin")
    if ws.allowed_origins and origin and origin.rstrip("/") not in ws.allowed_origins:
        raise HTTPException(403, "this website is not allowed to use this chat")
    if ws.allowed_origins and origin:
        request.state.cors_origin = origin.rstrip("/")
    return ws


async def _preflight(public_key: str, request: Request, db: AsyncSession) -> Response:
    ws = await db.scalar(select(SupportWorkspace).where(SupportWorkspace.public_key == public_key))
    origin = (request.headers.get("origin") or "").rstrip("/")
    method = (request.headers.get("access-control-request-method") or "").upper()
    asked = {h.strip().lower() for h in (request.headers.get("access-control-request-headers") or "").split(",") if h.strip()}
    allowed_headers = {h.strip().lower() for h in CORS_HEADERS.split(",")}
    if ws is None or not origin or origin not in (ws.allowed_origins or []) or method not in ("GET", "POST") or not asked <= allowed_headers:
        return Response(status_code=403)
    return Response(status_code=204, headers=_cors_headers(origin))


@router.options("/pub/support/{public_key}")
async def pub_preflight(public_key: str, request: Request, db: AsyncSession = Depends(get_session)):
    return await _preflight(public_key, request, db)


@router.options("/pub/support/{public_key}/{rest:path}")
async def pub_preflight_sub(public_key: str, rest: str, request: Request, db: AsyncSession = Depends(get_session)):
    return await _preflight(public_key, request, db)


def _limit(app, key: str, limit: int, window_s: float) -> None:
    if not app.engines["support"].limiter.allow(key, limit, window_s):
        raise HTTPException(429, "too many messages, please wait a moment")


async def _visitor(db: AsyncSession, ws: SupportWorkspace, token: str | None) -> SupportCustomer:
    if not token or len(token) < 20:
        raise HTTPException(401, "missing visitor token")
    c = await db.scalar(select(SupportCustomer).where(SupportCustomer.workspace_id == ws.id, SupportCustomer.channel == "web", SupportCustomer.external_id == s.hash_token(token)))
    if c is None:
        raise HTTPException(401, "unknown visitor token")
    return c


@router.get("/pub/support/{public_key}")
async def pub_info(public_key: str, request: Request, db: AsyncSession = Depends(get_session)):
    ws = await _public_ws(db, public_key, request)
    return {**ws.public_dict(), "open_now": s.is_open(ws)}


@router.post("/pub/support/{public_key}/start", status_code=201)
async def pub_start(public_key: str, body: StartIn, request: Request, app=Depends(get_app), db: AsyncSession = Depends(get_session)):
    ws = await _public_ws(db, public_key, request)
    ip = request.client.host if request.client else "?"
    _limit(app, f"start:{public_key}:{ip}", 10, 600)
    token = "vt_" + secrets.token_urlsafe(32)
    await s.get_or_create_customer(db, ws, "web", s.hash_token(token), body.model_dump(exclude_none=True))
    await db.commit()
    return {"visitor_token": token, "greeting": ws.greeting, "open_now": s.is_open(ws)}


@router.post("/pub/support/{public_key}/messages")
async def pub_message(public_key: str, body: CustomerMsgIn, request: Request, x_visitor_token: str | None = Header(default=None),
                      app=Depends(get_app), db: AsyncSession = Depends(get_session)):
    ws = await _public_ws(db, public_key, request)
    ip = request.client.host if request.client else "?"
    _limit(app, f"msg-ip:{public_key}:{ip}", 60, 300)
    _limit(app, f"msg-tok:{x_visitor_token}", 12, 60)
    customer = await _visitor(db, ws, x_visitor_token)
    try:
        out = await s.handle_customer_message(app, db, ws, customer, body.text)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return {"reply": out["reply"], "handed_to_person": out["handoff"], "ticket_status": out["ticket"].status}


@router.get("/pub/support/{public_key}/messages")
async def pub_history(public_key: str, request: Request, after: str | None = None, x_visitor_token: str | None = Header(default=None),
                      app=Depends(get_app), db: AsyncSession = Depends(get_session)):
    ws = await _public_ws(db, public_key, request)
    _limit(app, f"poll:{x_visitor_token}", 120, 60)
    customer = await _visitor(db, ws, x_visitor_token)
    t = await db.scalar(select(SupportTicket).where(SupportTicket.workspace_id == ws.id, SupportTicket.customer_id == customer.id).order_by(SupportTicket.created_at.desc()))
    if t is None:
        return {"messages": [], "ticket_status": None}
    msgs = [m.to_dict(public=True) for m in await s.messages_of(db, t.id)]
    if after:
        msgs = [m for m in msgs if m["created_at"] and m["created_at"] > after]
    return {"messages": msgs, "ticket_status": t.status}


@router.post("/pub/support/{public_key}/rating")
async def pub_rating(public_key: str, body: RatingIn, request: Request, x_visitor_token: str | None = Header(default=None),
                     app=Depends(get_app), db: AsyncSession = Depends(get_session)):
    ws = await _public_ws(db, public_key, request)
    _limit(app, f"rate:{x_visitor_token}", 5, 600)
    customer = await _visitor(db, ws, x_visitor_token)
    t = await db.scalar(select(SupportTicket).where(SupportTicket.workspace_id == ws.id, SupportTicket.customer_id == customer.id).order_by(SupportTicket.created_at.desc()))
    if t is None:
        raise HTTPException(404, "no conversation to rate")
    try:
        await s.rate(db, t, body.score, body.comment)
    except s.SupportError as exc:
        raise _err(exc) from exc
    await db.commit()
    return {"ok": True}
