from fastapi import APIRouter

from app.modules.health.router import router as health_router
from app.modules.auth.router import router as auth_router
from app.modules.events.router import router as events_router
from app.modules.guests.router import router as guests_router
from app.modules.weddings.router import router as weddings_router

api_router = APIRouter()
api_router.include_router(health_router, tags=["health"])
api_router.include_router(auth_router, tags=["authentication"])
api_router.include_router(weddings_router, prefix="/weddings", tags=["weddings"])
api_router.include_router(events_router, prefix="/weddings", tags=["events"])
api_router.include_router(guests_router, prefix="/weddings", tags=["guests"])
