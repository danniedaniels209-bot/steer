"""Visitor-only support stream. It shares no authentication or subscriptions with people WS."""
import asyncio
import json
import time

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from steer.support import service as support
from steer.support.models import SupportCustomer, SupportTicket, SupportWorkspace

router = APIRouter()


async def visitor(session, public_key, token, origin):
    if not isinstance(token, str) or not 20 <= len(token) <= 128:
        raise HTTPException(401, "invalid visitor token")
    workspace = await session.scalar(select(SupportWorkspace).where(SupportWorkspace.public_key == public_key))
    if workspace is None:
        raise HTTPException(401, "invalid visitor token")
    if workspace.allowed_origins and origin and origin.rstrip("/") not in workspace.allowed_origins:
        raise HTTPException(403, "origin not allowed")
    customer = await session.scalar(select(SupportCustomer).where(SupportCustomer.workspace_id == workspace.id,
        SupportCustomer.channel == "web", SupportCustomer.external_id == support.hash_token(token)))
    if customer is None:
        raise HTTPException(401, "invalid visitor token")
    return workspace, customer


async def snapshot(session, workspace, customer):
    ticket = await session.scalar(select(SupportTicket).where(SupportTicket.workspace_id == workspace.id,
        SupportTicket.customer_id == customer.id).order_by(SupportTicket.created_at.desc()))
    if ticket is None:
        return {"messages": [], "ticket_status": None}
    return {"messages": [message.to_dict(public=True) for message in await support.messages_of(session, ticket.id)],
            "ticket_status": ticket.status}


@router.websocket("/pub/support/{public_key}/ws")
async def support_socket(socket: WebSocket, public_key: str):
    app = socket.app.state.ctx
    engine = app.engines["support_channels"]
    await socket.accept()
    key = None
    try:
        if socket.query_params:
            await socket.close(code=4400)
            return
        ip = socket.client.host if socket.client else "unknown"
        engine.limiter.check(ip, "visitor-ws-auth", 30)
        raw = await asyncio.wait_for(socket.receive_text(), 10)
        if len(raw.encode()) > 1024:
            await socket.close(code=1009)
            return
        auth = json.loads(raw)
        if not isinstance(auth, dict) or set(auth) != {"type", "visitor_token"} or auth["type"] != "auth":
            raise HTTPException(401, "invalid visitor token")
        token, origin = auth["visitor_token"], socket.headers.get("origin")
        async with app.db.session_factory() as session:
            workspace, customer = await visitor(session, public_key, token, origin)
            key = (workspace.id, customer.id)
        if engine.visitor_sockets.get(key, 0) >= 3:
            key = None
            raise HTTPException(429, "too many visitor connections")
        engine.visitor_sockets[key] = engine.visitor_sockets.get(key, 0) + 1
        await socket.send_json({"type": "auth.ok"})
        seen, previous_status = set(), object()
        initialized = False
        last_poll = 0
        while True:
            if time.monotonic() - last_poll >= 2:
                async with app.db.session_factory() as session:
                    workspace, customer = await visitor(session, public_key, token, origin)
                    state = await snapshot(session, workspace, customer)
                if not initialized:
                    await socket.send_json({"type": "support.history", **state})
                    initialized = True
                else:
                    for message in state["messages"]:
                        if message["id"] not in seen:
                            await socket.send_json({"type": "support.message", "message": message})
                    if state["ticket_status"] != previous_status:
                        await socket.send_json({"type": "support.status", "ticket_status": state["ticket_status"]})
                seen = {message["id"] for message in state["messages"]}
                previous_status, last_poll = state["ticket_status"], time.monotonic()
            try:
                raw = await asyncio.wait_for(socket.receive_text(), 2)
            except asyncio.TimeoutError:
                continue
            engine.limiter.check(str(key), "visitor-ws-frame", 60)
            if len(raw.encode()) > 1024:
                await socket.close(code=1009)
                return
            if json.loads(raw) != {"type": "ping"}:
                await socket.send_json({"type": "error", "detail": "send messages through the support HTTP API"})
            else:
                await socket.send_json({"type": "pong"})
    except (HTTPException, ValueError, asyncio.TimeoutError):
        await socket.close(code=4401)
    except (WebSocketDisconnect, KeyError, RuntimeError):
        pass
    finally:
        if key is not None:
            count = engine.visitor_sockets.get(key, 1) - 1
            if count:
                engine.visitor_sockets[key] = count
            else:
                engine.visitor_sockets.pop(key, None)
