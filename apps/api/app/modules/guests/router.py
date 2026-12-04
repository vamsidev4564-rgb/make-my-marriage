import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.database import get_database
from app.core.sessions import get_current_user
from app.modules.guests.schemas import GuestCreate, GuestRSVPUpdate

router = APIRouter()

RSVP_STATUSES = ("pending", "attending", "declined")


def _serialize_guest(guest: dict) -> dict:
    created_at = guest.get("created_at") or datetime.now(UTC)
    updated_at = guest.get("updated_at") or created_at
    return {
        "id": guest["_id"],
        "name": guest["name"],
        "email": guest.get("email"),
        "rsvp_status": guest["rsvp_status"],
        "created_at": created_at.isoformat(),
        "updated_at": updated_at.isoformat(),
    }


def _member_filter(wedding_id: str, user_id: str) -> dict:
    return {
        "_id": wedding_id,
        "members": {"$elemMatch": {"user_id": user_id, "status": "active"}},
    }


def _require_wedding(wedding_id: str, user: dict, database) -> None:
    if not database.weddings.find_one(_member_filter(wedding_id, user["id"]), {"_id": 1}):
        raise HTTPException(status_code=404, detail="Wedding not found.")


@router.get("/{wedding_id}/guests")
def list_guests(
    wedding_id: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        _require_wedding(wedding_id, user, database)
        guests = list(database.guests.find({"wedding_id": wedding_id}).sort([("name", 1), ("_id", 1)]))
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not load the guest list. Please try again.") from error

    counts = {status: 0 for status in RSVP_STATUSES}
    for guest in guests:
        status = guest.get("rsvp_status", "pending")
        if status in counts:
            counts[status] += 1
    return {
        "guests": [_serialize_guest(guest) for guest in guests],
        "summary": {
            "total": len(guests),
            "attending": counts["attending"],
            "pending": counts["pending"],
            "declined": counts["declined"],
        },
    }


@router.post("/{wedding_id}/guests", status_code=201)
def add_guest(
    wedding_id: str,
    payload: GuestCreate,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        _require_wedding(wedding_id, user, database)
        now = datetime.now(UTC)
        guest = {
            "_id": f"guest_{secrets.token_urlsafe(12)}",
            "wedding_id": wedding_id,
            "name": payload.name,
            "email": payload.email,
            "rsvp_status": "pending",
            "created_at": now,
            "updated_at": now,
        }
        database.guests.insert_one(guest)
    except DuplicateKeyError as error:
        raise HTTPException(status_code=409, detail="A guest with this email is already on your list.") from error
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not add this guest. Please try again.") from error
    return _serialize_guest(guest)


@router.patch("/{wedding_id}/guests/{guest_id}")
def update_guest_rsvp(
    wedding_id: str,
    guest_id: str,
    payload: GuestRSVPUpdate,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        _require_wedding(wedding_id, user, database)
        result = database.guests.update_one(
            {"_id": guest_id, "wedding_id": wedding_id},
            {"$set": {"rsvp_status": payload.rsvp_status, "updated_at": datetime.now(UTC)}},
        )
        if result.matched_count != 1:
            raise HTTPException(status_code=404, detail="Guest not found.")
        guest = database.guests.find_one({"_id": guest_id, "wedding_id": wedding_id})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not update this RSVP. Please try again.") from error
    return _serialize_guest(guest)


@router.delete("/{wedding_id}/guests/{guest_id}", status_code=204)
def remove_guest(
    wedding_id: str,
    guest_id: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> None:
    try:
        _require_wedding(wedding_id, user, database)
        result = database.guests.delete_one({"_id": guest_id, "wedding_id": wedding_id})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not remove this guest. Please try again.") from error
    if result.deleted_count != 1:
        raise HTTPException(status_code=404, detail="Guest not found.")
