import hashlib
import json

from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session

router = APIRouter(tags=["master"])


@router.get("/master.geojson")
async def master_geojson(
    response: Response,
    session: AsyncSession = Depends(get_session),
    if_none_match: str | None = Header(default=None, alias="If-None-Match"),
):
    """Returns the full enrollment master view as GeoJSON FeatureCollection."""
    rows = await session.execute(text("SELECT * FROM v_master"))
    features = []
    for r in rows.mappings():
        if r["lng"] is None or r["lat"] is None:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [float(r["lng"]), float(r["lat"])]},
                "properties": {
                    "address_id": r["address_id"],
                    "address": r["address"],
                    "township": r["township"],
                    "primary_school_id": r["primary_school_id"],
                    "primary_school": r["primary_school_name"],
                    "primary_community": r["primary_community_name"],
                    "primary_notes": r["primary_notes"],
                    "middle_school_id": r["middle_school_id"],
                    "middle_school": r["middle_school_name"],
                    "middle_community": r["middle_community_name"],
                    "middle_notes": r["middle_notes"],
                    "is_nine_year": bool(r["is_nine_year"]),
                    "name_conflict": bool(r["name_conflict"]),
                },
            }
        )
    body = json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False)
    etag = '"' + hashlib.md5(body.encode("utf-8")).hexdigest() + '"'

    if if_none_match == etag:
        return Response(status_code=304)

    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "public, max-age=300"
    return Response(content=body, media_type="application/geo+json; charset=utf-8")
