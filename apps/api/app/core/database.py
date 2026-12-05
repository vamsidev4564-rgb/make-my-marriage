import logging
from threading import Lock

from fastapi import HTTPException
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from app.core.config import settings

logger = logging.getLogger(__name__)

client = MongoClient(
    settings.mongodb_uri,
    serverSelectionTimeoutMS=5000,
    tz_aware=True,
)
_index_lock = Lock()
_indexes_ready = False


def get_database():
    global _indexes_ready

    try:
        database = client[settings.mongodb_database]
        if not _indexes_ready:
            with _index_lock:
                if not _indexes_ready:
                    client.admin.command("ping")
                    database.users.create_index("email", unique=True)
                    database.otp_challenges.create_index("email", unique=True)
                    database.otp_challenges.create_index("expires_at", expireAfterSeconds=0)
                    database.sessions.create_index("token_hash", unique=True)
                    database.sessions.create_index("expires_at", expireAfterSeconds=0)
                    database.weddings.create_index("members.user_id")
                    database.invitations.create_index("token_hash", unique=True)
                    database.invitations.create_index("expires_at", expireAfterSeconds=0)
                    database.guests.create_index([("wedding_id", 1), ("name", 1)])
                    database.guests.create_index(
                        [("wedding_id", 1), ("email", 1)],
                        unique=True,
                        partialFilterExpression={"email": {"$type": "string"}},
                        name="unique_guest_email_per_wedding",
                    )
                    database.events.create_index(
                        [("wedding_id", 1), ("event_date", 1), ("start_time", 1), ("name", 1)]
                    )
                    _indexes_ready = True
        return database
    except PyMongoError as error:
        logger.error(
            "MongoDB initialization failed (%s, code=%s, codeName=%s)",
            type(error).__name__,
            getattr(error, "code", None),
            getattr(error, "code_name", None),
        )
        raise HTTPException(
            status_code=503,
            detail="The wedding workspace database is unavailable. Start MongoDB and try again.",
        ) from error
