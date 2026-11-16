from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, ConfigDict, Field

from steer.api.deps import current_user, get_app, get_session
from . import calls

router = APIRouter(prefix="/v1/people", tags=["calls"])


class NewCall(BaseModel):
    model_config = ConfigDict(extra="forbid")
    media: Literal["audio", "video"] = "audio"
    participant_ids: list[str] | None = Field(default=None, min_length=1, max_length=7)


@router.get("/calls/ice")
async def ice(response: Response, app=Depends(get_app), user=Depends(current_user)):
    app.engines["people"].limiter.check(user, "ice", 20)
    response.headers["Cache-Control"] = "no-store"
    return calls.ice_config()


@router.post("/conversations/{conversation_id}/calls", status_code=201)
async def create(conversation_id: str, body: NewCall, app=Depends(get_app),
                  user=Depends(current_user), session=Depends(get_session)):
    engine = app.engines["people"]
    engine.limiter.check(user, "call-create", 5)
    await engine.expire_calls()
    call = await calls.create(session, user, conversation_id, **body.model_dump())
    await session.commit()
    await engine.call_event(call.id, "ringing", user)
    return await calls.as_dict(session, call, user)


@router.get("/conversations/{conversation_id}/calls")
async def history(conversation_id: str, before: str | None = Query(default=None, max_length=32),
                   limit: int = Query(default=30, ge=1, le=100), user=Depends(current_user), session=Depends(get_session)):
    return await calls.history(session, user, conversation_id, before, limit)


@router.get("/calls/{call_id}")
async def detail(call_id: str, app=Depends(get_app), user=Depends(current_user), session=Depends(get_session)):
    await app.engines["people"].expire_calls()
    call, _ = await calls.authorized(session, user, call_id, terminal=True)
    return await calls.as_dict(session, call, user)


@router.post("/calls/{call_id}/{action}")
async def decision(call_id: str, action: Literal["accept", "decline", "cancel", "end"], app=Depends(get_app),
                    user=Depends(current_user), session=Depends(get_session)):
    engine = app.engines["people"]
    engine.limiter.check(user, "call-action", 30)
    call = await calls.action(session, user, call_id, action)
    await session.commit()
    await engine.call_event(call.id, "ended" if call.status == "ended" else action, user)
    return await calls.as_dict(session, call, user)
