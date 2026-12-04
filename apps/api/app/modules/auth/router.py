import hashlib
import hmac
import secrets
import smtplib
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.core.database import get_database
from app.core.sessions import create_session, destroy_session, get_current_user
from app.modules.auth.schemas import AuthUser, EmailRequest, VerifyCodeRequest

router = APIRouter(prefix="/auth")
_development_hash_key = secrets.token_bytes(32)


def _send_code(email: str, code: str) -> None:
    if not all((settings.smtp_host, settings.smtp_from_email)):
        if settings.environment.lower() == "development":
            return
        raise HTTPException(status_code=503, detail="Email delivery is not configured.")

    message = EmailMessage()
    message["Subject"] = "Your Make My Marriage sign-in code"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    message.set_content(
        f"Your sign-in code is {code}. It expires in {settings.otp_ttl_minutes} minutes.\n\n"
        "If you did not request this code, you can ignore this email."
    )

    try:
        if settings.smtp_use_ssl:
            with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                smtp.ehlo()
                if settings.smtp_starttls:
                    smtp.starttls()
                    smtp.ehlo()
                if settings.smtp_username:
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        raise HTTPException(status_code=503, detail="We could not send the sign-in email. Please try again.") from error


def _code_hash(code: str, salt: str) -> str:
    key = settings.auth_hash_key.encode("utf-8") or _development_hash_key
    message = f"{salt}:{code}".encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


@router.post("/request-otp")
def request_code(payload: EmailRequest, database=Depends(get_database)) -> dict:
    if settings.environment.lower() == "production" and len(settings.auth_hash_key) < 32:
        raise HTTPException(status_code=503, detail="Authentication is not configured securely.")
    now = datetime.now(UTC)
    previous = database.otp_challenges.find_one({"email": payload.email}, {"created_at": 1})
    if previous and previous.get("created_at", now) > now - timedelta(seconds=60):
        raise HTTPException(status_code=429, detail="Please wait a minute before requesting another code.")

    code = f"{secrets.randbelow(1_000_000):06d}"
    salt = secrets.token_urlsafe(16)
    _send_code(payload.email, code)

    try:
        database.otp_challenges.replace_one(
            {"email": payload.email},
            {
                "email": payload.email,
                "code_hash": _code_hash(code, salt),
                "salt": salt,
                "attempts": 0,
                "created_at": now,
                "expires_at": now + timedelta(minutes=settings.otp_ttl_minutes),
            },
            upsert=True,
        )
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not prepare your sign-in code. Please try again.") from error

    response = {"message": "If this email can receive sign-in codes, one is on its way."}
    smtp_ready = bool(settings.smtp_host and settings.smtp_from_email)
    if settings.environment.lower() == "development" and not smtp_ready:
        response["development_code"] = code
    return response


@router.post("/verify-otp", response_model=AuthUser)
def verify_code(
    payload: VerifyCodeRequest,
    response: Response,
    database=Depends(get_database),
) -> dict:
    now = datetime.now(UTC)
    challenge = database.otp_challenges.find_one(
        {"email": payload.email, "expires_at": {"$gt": now}}
    )
    if not challenge:
        raise HTTPException(status_code=400, detail="That code has expired. Request a new one.")
    if challenge.get("attempts", 0) >= 5:
        raise HTTPException(status_code=429, detail="Too many attempts. Request a new code.")

    if not secrets.compare_digest(
        challenge["code_hash"], _code_hash(payload.otp, challenge["salt"])
    ):
        database.otp_challenges.update_one({"_id": challenge["_id"]}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="That code did not match. Please try again.")

    database.otp_challenges.delete_one({"_id": challenge["_id"]})
    user_id = f"user_{secrets.token_urlsafe(18)}"
    database.users.update_one(
        {"email": payload.email},
        {"$setOnInsert": {"_id": user_id, "email": payload.email, "created_at": now}},
        upsert=True,
    )
    user = database.users.find_one({"email": payload.email}, {"email": 1})
    create_session(response, user["_id"], database)
    return {"id": user["_id"], "email": user["email"]}


@router.get("/me", response_model=AuthUser)
def current_user(user=Depends(get_current_user)) -> dict:
    return user


@router.post("/logout")
def logout(request: Request, response: Response, database=Depends(get_database)) -> dict[str, str]:
    destroy_session(request, response, database)
    return {"message": "Signed out."}
