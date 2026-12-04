import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import PyMongoError

from app.core.database import get_database
from app.core.sessions import get_current_user
from app.modules.events.schemas import EventInput

router = APIRouter()


def _member_filter(wedding_id: str, user_id: str) -> dict:
    return {
        "_id": wedding_id,
        "members": {"$elemMatch": {"user_id": user_id, "status": "active"}},
    }


def _require_wedding(wedding_id: str, user: dict, database) -> None:
    if not database.weddings.find_one(_member_filter(wedding_id, user["id"]), {"_id": 1}):
        raise HTTPException(status_code=404, detail="Wedding not found.")


def _event_values(payload: EventInput) -> dict:
    return {
        "name": payload.name,
        "event_date": payload.event_date.isoformat(),
        "start_time": payload.start_time.isoformat(timespec="minutes") if payload.start_time else None,
        "venue": payload.venue,
        "notes": payload.notes,
    }


def _serialize_event(event: dict) -> dict:
    return {
        "id": event["_id"],
        "name": event["name"],
        "event_date": event["event_date"],
        "start_time": event.get("start_time"),
        "venue": event.get("venue", ""),
        "notes": event.get("notes", ""),
        "created_at": event["created_at"].isoformat(),
        "updated_at": event["updated_at"].isoformat(),
    }


@router.get("/{wedding_id}/events")
def list_events(
    wedding_id: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> list[dict]:
    try:
        _require_wedding(wedding_id, user, database)
        events = list(
            database.events.find({"wedding_id": wedding_id}).sort(
                [("event_date", 1), ("start_time", 1), ("name", 1)]
            )
        )
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not load your celebrations. Please try again.") from error
    return [_serialize_event(event) for event in events]


@router.post("/{wedding_id}/events", status_code=201)
def create_event(
    wedding_id: str,
    payload: EventInput,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        _require_wedding(wedding_id, user, database)
        now = datetime.now(UTC)
        event = {
            "_id": f"event_{secrets.token_urlsafe(12)}",
            "wedding_id": wedding_id,
            **_event_values(payload),
            "created_at": now,
            "updated_at": now,
        }
        database.events.insert_one(event)
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not save this celebration. Please try again.") from error
    return _serialize_event(event)


@router.patch("/{wedding_id}/events/{event_id}")
def update_event(
    wedding_id: str,
    event_id: str,
    payload: EventInput,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> dict:
    try:
        _require_wedding(wedding_id, user, database)
        result = database.events.update_one(
            {"_id": event_id, "wedding_id": wedding_id},
            {"$set": {**_event_values(payload), "updated_at": datetime.now(UTC)}},
        )
        if result.matched_count != 1:
            raise HTTPException(status_code=404, detail="Celebration not found.")
        event = database.events.find_one({"_id": event_id, "wedding_id": wedding_id})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not update this celebration. Please try again.") from error
    return _serialize_event(event)


@router.delete("/{wedding_id}/events/{event_id}", status_code=204)
def remove_event(
    wedding_id: str,
    event_id: str,
    user=Depends(get_current_user),
    database=Depends(get_database),
) -> None:
    try:
        _require_wedding(wedding_id, user, database)
        result = database.events.delete_one({"_id": event_id, "wedding_id": wedding_id})
    except PyMongoError as error:
        raise HTTPException(status_code=503, detail="Could not remove this celebration. Please try again.") from error
    if result.deleted_count != 1:
        raise HTTPException(status_code=404, detail="Celebration not found.")
