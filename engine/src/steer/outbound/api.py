from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import select, update

from steer.agent.tools import ToolInputError
from steer.api.deps import current_user, get_app, get_session
from steer.db import utcnow
from steer.tools.messaging import Draft

from . import service
from .credentials import account_scope
from .models import Delivery
from .transports import DeliveryFailure

class PrivateRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()
        async def private_handler(request):
            try:
                return await handler(request)
            except RequestValidationError:
                return JSONResponse(status_code=422, content={"detail": "invalid outbound request fields"}, headers={"Cache-Control": "no-store"})
        return private_handler


router = APIRouter(prefix="/v1/outbound", tags=["outbound delivery"], route_class=PrivateRoute)


class SMTPIn(BaseModel):
    host: str = Field(min_length=1, max_length=253)
    port: int = 465
    tls_mode: Literal["ssl", "starttls"] = "ssl"
    from_email: str = Field(min_length=3, max_length=254)
    username: str = Field(min_length=1, max_length=254)
    password: SecretStr = Field(min_length=1, max_length=4096)


@router.get("/smtp")
async def get_smtp(response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    row = await service.account_for(s, user)
    hosts = sorted({h.strip() for h in app.engines["outbound"].settings.outbound_smtp_hosts.split(",") if h.strip()})
    return {"configured": row is not None and row.enabled, "account": row.to_dict() if row else None, "allowed_hosts": hosts}


@router.put("/smtp")
async def put_smtp(body: SMTPIn, response: Response, app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    info = body.model_dump()
    info["password"] = body.password.get_secret_value()
    try:
        row = await service.save_account(app.engines["outbound"], s, user, info)
    except ToolInputError as exc:
        raise HTTPException(422, str(exc)) from None
    return row.to_dict()


@router.delete("/smtp", status_code=204)
async def delete_smtp(s=Depends(get_session), user=Depends(current_user)):
    row = await service.account_for(s, user)
    if row:
        await service.cancel_pending(s, row)
        row.enabled, row.credential_ciphertext = False, ""
        row.generation += 1
        await s.commit()
    return Response(status_code=204)


@router.post("/smtp/test")
async def test_smtp(app=Depends(get_app), s=Depends(get_session), user=Depends(current_user)):
    engine = app.engines["outbound"]
    engine.limiter.check(user, "smtp-test", 3)
    row = await service.account_for(s, user)
    if row is None or not row.enabled:
        raise HTTPException(422, "configure SMTP first")
    try:
        service.allowed_host(engine, row.host)
        credentials = engine.cipher.open(account_scope(row), row.credential_ciphertext)
        await engine.transport.smtp(row.to_dict(), credentials, None, "", "", "")
    except (DeliveryFailure, ToolInputError) as exc:
        return {"ok": False, "error_code": exc.code if isinstance(exc, DeliveryFailure) else "configuration_error"}
    return {"ok": True}  # Authenticated connection only; no email sent.


@router.get("/deliveries")
async def list_deliveries(response: Response, limit: int = 50, s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return [row.to_dict() for row in (await s.scalars(select(Delivery).where(Delivery.user_id == user)
        .order_by(Delivery.created_at.desc(), Delivery.id.desc()).limit(min(max(limit, 1), 100)))).all()]


@router.get("/deliveries/{delivery_id}")
async def get_delivery(delivery_id: str, response: Response, s=Depends(get_session), user=Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    row = await s.get(Delivery, delivery_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "delivery not found")
    return row.to_dict()


@router.post("/deliveries/{delivery_id}/cancel")
async def cancel_delivery(delivery_id: str, s=Depends(get_session), user=Depends(current_user)):
    row = await s.get(Delivery, delivery_id)
    if row is None or row.user_id != user:
        raise HTTPException(404, "delivery not found")
    changed = await s.execute(update(Delivery).where(Delivery.id == delivery_id, Delivery.user_id == user, Delivery.status == "pending")
        .values(status="cancelled", payload_ciphertext="", finished_at=utcnow()).execution_options(synchronize_session=False))
    if changed.rowcount != 1:
        raise HTTPException(409, "only pending delivery can be cancelled; a started send cannot be undone")
    await s.execute(update(Draft).where(Draft.id == row.draft_id, Draft.user_id == user).values(status="discarded"))
    await s.commit()
    return {"id": delivery_id, "status": "cancelled"}
