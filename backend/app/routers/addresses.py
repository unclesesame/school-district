from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import AddressDetail, SchoolBrief

router = APIRouter(tags=["addresses"])


@router.get("/addresses/{address_id}", response_model=AddressDetail)
async def get_address(
    address_id: int, session: AsyncSession = Depends(get_session)
) -> AddressDetail:
    addr = (
        await session.execute(
            text(
                # SRID 4326 lat-first quirk: ST_X→lat, ST_Y→lng.
                "SELECT id, raw_text, township, "
                "       ST_Y(location) AS lng, ST_X(location) AS lat "
                "FROM addresses WHERE id = :id"
            ),
            {"id": address_id},
        )
    ).mappings().first()
    if addr is None:
        raise HTTPException(404, "address not found")

    zones = (
        await session.execute(
            text(
                "SELECT ez.level, ez.community_name, ez.notes, "
                "       s.id AS sid, s.name AS sname, s.township AS stownship "
                "FROM enrollment_zones ez "
                "JOIN schools s ON s.id = ez.school_id "
                "WHERE ez.address_id = :id"
            ),
            {"id": address_id},
        )
    ).mappings().all()

    primary = primary_community = primary_notes = None
    middle = middle_community = middle_notes = None
    for z in zones:
        if z["level"] == 1:
            primary = SchoolBrief(id=z["sid"], name=z["sname"], level=1, township=z["stownship"])
            primary_community, primary_notes = z["community_name"], z["notes"]
        elif z["level"] == 6:
            middle = SchoolBrief(id=z["sid"], name=z["sname"], level=6, township=z["stownship"])
            middle_community, middle_notes = z["community_name"], z["notes"]

    is_nine_year = bool(primary and middle and primary.name == middle.name)
    name_conflict = bool(
        primary_community
        and middle_community
        and primary_community != middle_community
    )

    return AddressDetail(
        id=addr["id"],
        address=addr["raw_text"],
        township=addr["township"],
        lat=float(addr["lat"]) if addr["lat"] is not None else None,
        lng=float(addr["lng"]) if addr["lng"] is not None else None,
        primary_school=primary,
        primary_community_name=primary_community,
        primary_notes=primary_notes,
        middle_school=middle,
        middle_community_name=middle_community,
        middle_notes=middle_notes,
        is_nine_year=is_nine_year,
        name_conflict=name_conflict,
    )
