"""Authentication validation never echoes credentials or one-time tokens."""
from fastapi import HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute


class AuthPrivateRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()
        async def private_handler(request):
            try:
                response = await handler(request)
                response.headers["Cache-Control"] = "no-store"
                return response
            except RequestValidationError as exc:
                fields = {"email", "password", "confirm_password", "token", "refresh_token", "display_name", "locale", "timezone", "name", "expires_in_days"}
                errors = [{"loc": ["body", error["loc"][1] if len(error.get("loc", ())) > 1 and error["loc"][1] in fields else "body"],
                           "msg": error["msg"], "type": error["type"]} for error in exc.errors()]
                return JSONResponse(status_code=422, content={"detail": errors}, headers={"Cache-Control": "no-store"})
            except HTTPException as exc:
                exc.headers = {**(exc.headers or {}), "Cache-Control": "no-store"}
                raise
        return private_handler
