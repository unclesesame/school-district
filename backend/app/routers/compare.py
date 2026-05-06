from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import bindparam, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import AddressDetail, CompareResponse, SchoolBrief

router = APIRouter(tags=["compare"])

MAX_COMPARE = 4


def _parse_ids(ids: str) -> list[int]:
    out: list[int] = []
    for part in ids.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            out.append(int(part))
        except ValueError:
            raise HTTPException(400, f"invalid id: {part!r}")
    if not out:
        raise HTTPException(400, "ids is empty")
    if len(out) > MAX_COMPARE:
        raise HTTPException(400, f"at most {MAX_COMPARE} ids allowed")
    # Preserve user-specified order while removing dups.
    seen: set[int] = set()
    deduped: list[int] = []
    for i in out:
        if i in seen:
            continue
        seen.add(i)
        deduped.append(i)
    return deduped


@router.get("/compare", response_model=CompareResponse)
async def compare(
    ids: str = Query(..., description="Comma-separated address ids; up to 4"),
    session: AsyncSession = Depends(get_session),
) -> CompareResponse:
    id_list = _parse_ids(ids)

    addr_rows = (
        await session.execute(
            text(
                # SRID 4326 lat-first quirk: ST_X→lat, ST_Y→lng.
                "SELECT id, raw_text, township, "
                "       ST_Y(location) AS lng, ST_X(location) AS lat "
                "FROM addresses WHERE id IN :ids"
            ).bindparams(bindparam("ids", expanding=True)),
            {"ids": id_list},
        )
    ).mappings().all()

    zone_rows = (
        await session.execute(
            text(
                "SELECT ez.address_id, ez.level, ez.community_name, ez.notes, "
                "       s.id AS sid, s.name AS sname, s.township AS stownship "
                "FROM enrollment_zones ez "
                "JOIN schools s ON s.id = ez.school_id "
                "WHERE ez.address_id IN :ids"
            ).bindparams(bindparam("ids", expanding=True)),
            {"ids": id_list},
        )
    ).mappings().all()

    addrs = {r["id"]: r for r in addr_rows}
    zones_by_addr: dict[int, list] = {}
    for z in zone_rows:
        zones_by_addr.setdefault(z["address_id"], []).append(z)

    items: list[AddressDetail] = []
    for aid in id_list:  # preserve request order
        addr = addrs.get(aid)
        if addr is None:
            continue  # silently drop missing; UI shows count mismatch if it cares
        primary = primary_community = primary_notes = None
        middle = middle_community = middle_notes = None
        for z in zones_by_addr.get(aid, []):
            if z["level"] == 1:
                primary = SchoolBrief(
                    id=z["sid"], name=z["sname"], level=1, township=z["stownship"]
                )
                primary_community, primary_notes = z["community_name"], z["notes"]
            elif z["level"] == 6:
                middle = SchoolBrief(
                    id=z["sid"], name=z["sname"], level=6, township=z["stownship"]
                )
                middle_community, middle_notes = z["community_name"], z["notes"]

        is_nine_year = bool(primary and middle and primary.name == middle.name)
        name_conflict = bool(
            primary_community
            and middle_community
            and primary_community != middle_community
        )

        items.append(
            AddressDetail(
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
        )

    return CompareResponse(items=items)
