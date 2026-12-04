import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.core.database import get_database
from app.core.sessions import get_current_user
from app.modules.weddings.schemas import PartnerInvitationCreate, WeddingCreate

router = APIRouter()


def _serialize_wedding(wedding: dict) -> dict:
    return {
        "id": wedding["_id"],
        "bride_name": wedding["bride_name"],
        "groom_name": wedding["groom_name"],
        "wedding_date": wedding["wedding_date"].isoformat(),
        "location": wedding["location"],
        "description": wedding.get("description", ""),
        "members": [
            {"email": member["email"], "role": member["role"], "status": member["status"]}
            for member in wedding.get("members", [])
        ],
        "created_at": wedding["created_at"].isoformat(),
    }


def _member_filter(wedding_id: str, user_id: str) -> dict:
    return {
        "_id": wedding_id,
        "members": {"$elemMatch": {"user_id": user_id, "status": "active"}},
    }


@router.get("")
def list_weddings(user=Depends(get_current_user), database=Depends(get_database)) -> list[dict]:
    try:
        return [_serialize_wedding(wedding) for wedding in database.weddings.find({"members.user_id": user["id"]})]
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not load your weddings. Please try again.") from error


@router.post("")
def create_wedding(
    payload: WeddingCreate,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    if not payload.bride_name or not payload.groom_name or not payload.location:
        raise HTTPException(status_code=422, detail="Fill in both names and the wedding location.")

    wedding_id = f"wedding_{secrets.token_urlsafe(12)}"
    now = datetime.now(UTC)
    wedding = {
        "_id": wedding_id,
        "bride_name": payload.bride_name,
        "groom_name": payload.groom_name,
        "wedding_date": datetime.combine(payload.wedding_date, datetime.min.time(), tzinfo=UTC),
        "location": payload.location,
        "description": payload.description,
        "status": "planning",
        "members": [{"user_id": user["id"], "email": user["email"], "role": "owner", "status": "active"}],
        "created_at": now,
    }
    try:
        database.weddings.insert_one(wedding)
        return _serialize_wedding(wedding)
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not save the wedding. Please try again.") from error


@router.get("/{wedding_id}")
def get_wedding(
    wedding_id: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        wedding = database.weddings.find_one(_member_filter(wedding_id, user["id"]))
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not load this wedding. Please try again.") from error
    if not wedding:
        raise HTTPException(status_code=404, detail="Wedding not found.")
    return _serialize_wedding(wedding)


@router.post("/{wedding_id}/partner-invitation")
def invite_partner(
    wedding_id: str,
    payload: PartnerInvitationCreate,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    wedding = database.weddings.find_one(_member_filter(wedding_id, user["id"]))
    if not wedding:
        raise HTTPException(status_code=404, detail="Wedding not found.")
    if not any(
        member.get("user_id") == user["id"]
        and member.get("role") == "owner"
        and member.get("status") == "active"
        for member in wedding.get("members", [])
    ):
        raise HTTPException(status_code=403, detail="Only the wedding owners can invite a partner.")
    if payload.email == user["email"]:
        raise HTTPException(status_code=400, detail="Use your partner’s email address.")

    active_owners = [member for member in wedding.get("members", []) if member.get("role") == "owner" and member.get("status") == "active"]
    if len(active_owners) >= 2:
        raise HTTPException(status_code=409, detail="This wedding already has two owners.")
    if any(member.get("email") == payload.email and member.get("status") == "active" for member in wedding.get("members", [])):
        raise HTTPException(status_code=409, detail="That person already has access to this wedding.")

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(UTC) + timedelta(days=7)
    invite_origin = settings.web_origin.split(",", 1)[0].strip().rstrip("/")
    invite_url = f"{invite_origin}/invitations/{token}"
    try:
        database.invitations.update_many(
            {"wedding_id": wedding_id, "status": "pending"},
            {"$set": {"status": "superseded"}},
        )
        database.invitations.insert_one(
            {
                "wedding_id": wedding_id,
                "invited_email": payload.email,
                "invited_by": user["id"],
                "token_hash": token_hash,
                "status": "pending",
                "created_at": datetime.now(UTC),
                "expires_at": expires_at,
            }
        )
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not create the invitation. Please try again.") from error

    return {"email": payload.email, "invitation_url": invite_url, "expires_at": expires_at.isoformat()}


@router.post("/invitations/{token}/accept")
def accept_invitation(
    token: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    invitation = database.invitations.find_one(
        {"token_hash": token_hash, "status": "pending", "expires_at": {"$gt": datetime.now(UTC)}}
    )
    if not invitation:
        raise HTTPException(status_code=404, detail="This invitation has expired or is no longer available.")
    if invitation["invited_email"] != user["email"]:
        raise HTTPException(status_code=403, detail=f"Sign in as {invitation['invited_email']} to accept this invitation.")

    wedding = database.weddings.find_one({"_id": invitation["wedding_id"]})
    if not wedding:
        raise HTTPException(status_code=404, detail="The wedding workspace no longer exists.")
    if any(member.get("user_id") == user["id"] for member in wedding.get("members", [])):
        database.invitations.update_one({"_id": invitation["_id"]}, {"$set": {"status": "accepted"}})
        return {"wedding_id": wedding["_id"]}

    active_owners = [member for member in wedding.get("members", []) if member.get("role") == "owner" and member.get("status") == "active"]
    if len(active_owners) >= 2:
        raise HTTPException(status_code=409, detail="This wedding already has two owners.")

    try:
        added_member = database.weddings.update_one(
            {
                "_id": wedding["_id"],
                "$expr": {
                    "$lt": [
                        {
                            "$size": {
                                "$filter": {
                                    "input": "$members",
                                    "as": "member",
                                    "cond": {
                                        "$and": [
                                            {"$eq": ["$$member.role", "owner"]},
                                            {"$eq": ["$$member.status", "active"]},
                                        ]
                                    },
                                }
                            }
                        },
                        2,
                    ]
                },
            },
            {
                "$addToSet": {
                    "members": {
                        "user_id": user["id"],
                        "email": user["email"],
                        "role": "owner",
                        "status": "active",
                    }
                }
            },
        )
        if added_member.modified_count != 1:
            raise HTTPException(status_code=409, detail="This wedding already has two owners.")
        database.invitations.update_one({"_id": invitation["_id"]}, {"$set": {"status": "accepted"}})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not join this wedding. Please try again.") from error

    return {"wedding_id": wedding["_id"]}
