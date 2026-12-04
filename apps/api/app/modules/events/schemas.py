from datetime import date, time

from pydantic import BaseModel, Field, field_validator


class EventInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    event_date: date
    start_time: time | None = None
    venue: str = Field(default="", max_length=160)
    notes: str = Field(default="", max_length=500)

    @field_validator("name", "venue", "notes")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("name")
    @classmethod
    def require_name(cls, value: str) -> str:
        if not value:
            raise ValueError("Enter a name for this celebration.")
        return value

    @field_validator("start_time")
    @classmethod
    def minute_precision(cls, value: time | None) -> time | None:
        if value and (value.second or value.microsecond):
            raise ValueError("Choose a time in hours and minutes.")
        return value
