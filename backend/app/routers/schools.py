"""School-related endpoints: detail + zones GeoJSON (incl. F10 approximate boundary)."""
import json

from fastapi import APIRouter, Depends, HTTPException, Response
from redis.asyncio import Redis, from_url
from shapely import concave_hull
from shapely.geometry import MultiPoint, mapping
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.schemas import SchoolDetail

router = APIRouter(tags=["schools"])

_redis: Redis | None = None
ZONES_TTL_SECONDS = 30 * 24 * 3600
# Boundary heuristics
MIN_POINTS_FOR_BOUNDARY = 5
CONCAVE_RATIO = 0.3  # 0=most concave, 1=convex; 0.3 picked empirically for urban clusters


async def _get_redis() -> Redis:
    global _redis
    if _redis is None:
        _redis = from_url(settings.redis_url, encoding="utf-8", decode_responses=True)
    return _redis


@router.get("/schools/{school_id}", response_model=SchoolDetail)
async def get_school(school_id: int, session: AsyncSession = Depends(get_session)) -> SchoolDetail:
    school = (
        await session.execute(
            text("SELECT id, name, level, township FROM schools WHERE id = :id"),
            {"id": school_id},
        )
    ).mappings().first()
    if school is None:
        raise HTTPException(404, "school not found")

    rows = (
        await session.execute(
            text(
                "SELECT a.township AS township, COUNT(*) AS c "
                "FROM enrollment_zones ez "
                "JOIN addresses a ON a.id = ez.address_id "
                "WHERE ez.school_id = :id GROUP BY a.township"
            ),
            {"id": school_id},
        )
    ).mappings().all()
    townships = {r["township"]: r["c"] for r in rows if r["township"]}
    address_count = sum(townships.values())

    is_nine_year_row = (
        await session.execute(
            text(
                "SELECT 1 FROM v_nine_year_schools "
                "WHERE primary_id = :id OR middle_id = :id"
            ),
            {"id": school_id},
        )
    ).first()

    notes_samples = [
        r[0] for r in (
            await session.execute(
                text(
                    "SELECT DISTINCT notes FROM enrollment_zones "
                    "WHERE school_id = :id AND notes IS NOT NULL AND notes <> '' LIMIT 5"
                ),
                {"id": school_id},
            )
        ).all()
    ]

    return SchoolDetail(
        id=school["id"],
        name=school["name"],
        level=school["level"],
        township=school["township"],
        address_count=address_count,
        townships=townships,
        is_nine_year=bool(is_nine_year_row),
        notes_samples=notes_samples,
    )


def _build_boundary(points: list[tuple[float, float]]) -> dict | None:
    """Return GeoJSON Polygon geometry approximating the school's enrollment area.

    Strategy: concave hull (ratio=0.3). If the result degenerates (LineString for
    near-collinear input), fall back to the convex hull. If even that isn't a
    Polygon (e.g. < 3 distinct points), return None.
    """
    if len(points) < MIN_POINTS_FOR_BOUNDARY:
        return None
    multi = MultiPoint(points)
    try:
        hull = concave_hull(multi, ratio=CONCAVE_RATIO)
    except Exception:
        hull = multi.convex_hull
    if hull.is_empty or hull.geom_type != "Polygon":
        hull = multi.convex_hull
    if hull.geom_type != "Polygon":
        return None
    return mapping(hull)


@router.get("/schools/{school_id}/zones.geojson")
async def school_zones(
    school_id: int,
    response: Response,
    session: AsyncSession = Depends(get_session),
):
    """All geocoded enrollment addresses for a school, plus an approximate boundary polygon (F10)."""
    school = (
        await session.execute(
            text("SELECT id, name, level FROM schools WHERE id = :id"), {"id": school_id}
        )
    ).mappings().first()
    if school is None:
        raise HTTPException(404, "school not found")

    redis = await _get_redis()
    cache_key = f"zones:v1:{school_id}"
    cached = await redis.get(cache_key)
    if cached:
        response.headers["Cache-Control"] = "public, max-age=86400"
        return Response(content=cached, media_type="application/geo+json; charset=utf-8")

    rows = (
        await session.execute(
            text(
                # SRID 4326 lat-first quirk: ST_X→lat, ST_Y→lng.
                "SELECT DISTINCT a.id AS aid, a.raw_text, a.township, "
                "       ST_Y(a.location) AS lng, ST_X(a.location) AS lat "
                "FROM addresses a "
                "JOIN enrollment_zones ez ON ez.address_id = a.id "
                "WHERE ez.school_id = :id AND a.geocode_status = 'ok'"
            ),
            {"id": school_id},
        )
    ).mappings().all()

    point_features = []
    coords: list[tuple[float, float]] = []
    for r in rows:
        if r["lng"] is None or r["lat"] is None:
            continue
        lng = float(r["lng"])
        lat = float(r["lat"])
        coords.append((lng, lat))
        point_features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lng, lat]},
                "properties": {
                    "address_id": r["aid"],
                    "address": r["raw_text"],
                    "township": r["township"],
                    "kind": "address",
                },
            }
        )

    features = list(point_features)
    boundary_geom = _build_boundary(coords)
    if boundary_geom is not None:
        features.append(
            {
                "type": "Feature",
                "geometry": boundary_geom,
                "properties": {
                    "kind": "boundary",
                    "school_id": school["id"],
                    "school_name": school["name"],
                    "level": school["level"],
                    "address_count": len(coords),
                    "approximate": True,
                    "disclaimer": "非官方边界，由对口地段坐标自动估算，仅供参考",
                },
            }
        )

    body = json.dumps(
        {
            "type": "FeatureCollection",
            "features": features,
            "school": {"id": school["id"], "name": school["name"], "level": school["level"]},
            "address_count": len(coords),
            "has_boundary": boundary_geom is not None,
        },
        ensure_ascii=False,
    )
    await redis.setex(cache_key, ZONES_TTL_SECONDS, body)
    response.headers["Cache-Control"] = "public, max-age=86400"
    return Response(content=body, media_type="application/geo+json; charset=utf-8")
