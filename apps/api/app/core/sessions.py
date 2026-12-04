import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, Request, Response
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.core.database import get_database


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(response: Response, user_id: str, database) -> None:
    token = secrets.token_urlsafe(40)
    expires_at = datetime.now(UTC) + timedelta(days=settings.session_ttl_days)
    database.sessions.insert_one(
        {
            "token_hash": _token_hash(token),
            "user_id": user_id,
            "created_at": datetime.now(UTC),
            "expires_at": expires_at,
        }
    )
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.environment.lower() == "production",
        samesite="lax",
        max_age=settings.session_ttl_days * 24 * 60 * 60,
        path="/",
    )


def get_current_user(request: Request, database=Depends(get_database)) -> dict:
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in to continue.")

    try:
        session = database.sessions.find_one(
            {"token_hash": _token_hash(token), "expires_at": {"$gt": datetime.now(UTC)}}
        )
        if not session:
            raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
        user = database.users.find_one({"_id": session["user_id"]}, {"email": 1})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not load your session. Please try again.") from error

    if not user:
        raise HTTPException(status_code=401, detail="Your account could not be found. Please sign in again.")
    request.state.session_id = session["_id"]
    return {"id": user["_id"], "email": user["email"]}


def destroy_session(request: Request, response: Response, database) -> None:
    token = request.cookies.get(settings.session_cookie_name)
    if token:
        database.sessions.delete_one({"token_hash": _token_hash(token)})
    response.delete_cookie(
        settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=settings.environment.lower() == "production",
        samesite="lax",
    )
