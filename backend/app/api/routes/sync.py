"""Delta sync endpoint for offline-first clients.

`GET /api/v1/sync?since=<ISO-8601-timestamp>` returns all records that were
created or updated after the given timestamp, across projects, towers, floors,
units, and media assets. Clients use the returned `server_timestamp` as the
`since` value on the next poll, achieving eventually-consistent offline-first
sync without polling every endpoint individually.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models import Floor, MediaAsset, Project, Tower, Unit

router = APIRouter(tags=["sync"])


class SyncProject(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    city: str
    status: str
    updated_at: datetime


class SyncTower(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    name: str
    updated_at: datetime


class SyncFloor(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tower_id: int
    number: int
    updated_at: datetime


class SyncUnit(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    floor_id: int
    unit_number: str
    bhk: int
    price: float
    status: str
    updated_at: datetime


class SyncMedia(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    media_type: str
    url: str
    updated_at: datetime


class SyncResponse(BaseModel):
    server_timestamp: str
    projects: list[SyncProject] = []
    towers: list[SyncTower] = []
    floors: list[SyncFloor] = []
    units: list[SyncUnit] = []
    media: list[SyncMedia] = []


@router.get("/sync", response_model=SyncResponse)
def sync(
    since: Optional[str] = Query(
        None,
        description="ISO-8601 timestamp. Returns records updated after this time.",
    ),
    db: Session = Depends(get_db),
):
    since_dt: Optional[datetime] = None
    if since:
        try:
            since_dt = datetime.fromisoformat(since)
        except ValueError:
            since_dt = None

    now = datetime.now(timezone.utc)

    def _rows(model, order_by=None):
        stmt = select(model)
        if since_dt is not None:
            stmt = stmt.where(model.updated_at > since_dt)
        if order_by is not None:
            stmt = stmt.order_by(order_by)
        return list(db.scalars(stmt))

    projects = _rows(Project, Project.updated_at)
    towers = _rows(Tower, Tower.updated_at)
    floors = _rows(Floor, Floor.updated_at)
    units = _rows(Unit, Unit.updated_at)
    media = _rows(MediaAsset, MediaAsset.updated_at)

    return SyncResponse(
        server_timestamp=now.isoformat(),
        projects=projects,
        towers=towers,
        floors=floors,
        units=units,
        media=media,
    )
