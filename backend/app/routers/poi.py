import json

from fastapi import APIRouter, Depends, HTTPException, Query
from redis.asyncio import Redis, from_url
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.metrics import poi_cache_hits_total
from app.services.amap import AmapClient

router = APIRouter(tags=["poi"])

_redis: Redis | None = None
POI_TTL_SECONDS = 7 * 24 * 3600


async def _get_redis() -> Redis:
    global _redis
    if _redis is None:
        _redis = from_url(settings.redis_url, encoding="utf-8", decode_responses=True)
    return _redis


@router.get("/poi/{address_id}")
async def get_poi(
    address_id: int,
    radius: int = Query(default=1000, le=3000, ge=100),
    types: str = Query(default="subway,bus", description="comma-separated: subway,bus"),
    session: AsyncSession = Depends(get_session),
):
    addr = (
        await session.execute(
            text(
                # SRID 4326 lat-first quirk: ST_X→lat, ST_Y→lng.
                "SELECT id, raw_text, ST_Y(location) AS lng, ST_X(location) AS lat "
                "FROM addresses WHERE id = :id"
            ),
            {"id": address_id},
        )
    ).mappings().first()
    if addr is None:
        raise HTTPException(404, "address not found")
    if addr["lng"] is None or addr["lat"] is None:
        raise HTTPException(409, "address not geocoded yet")

    redis = await _get_redis()
    poi_types = [t.strip() for t in types.split(",") if t.strip()]
    out: dict[str, list] = {}

    for poi_type in poi_types:
        cache_key = f"poi:{address_id}:{poi_type}:{radius}"
        cached = await redis.get(cache_key)
        if cached:
            poi_cache_hits_total.labels(layer="redis").inc()
            out[poi_type] = json.loads(cached)
            continue

        # Try MySQL fallback (30d)
        mysql_row = (
            await session.execute(
                text(
                    "SELECT payload FROM poi_cache "
                    "WHERE address_id = :id AND poi_type = :t "
                    "AND TIMESTAMPDIFF(DAY, fetched_at, NOW()) < 30"
                ),
                {"id": address_id, "t": f"{poi_type}:{radius}"},
            )
        ).first()
        if mysql_row:
            poi_cache_hits_total.labels(layer="mysql").inc()
            payload = mysql_row[0] if isinstance(mysql_row[0], list) else json.loads(mysql_row[0])
            out[poi_type] = payload
            await redis.setex(cache_key, POI_TTL_SECONDS, json.dumps(payload, ensure_ascii=False))
            continue

        # Fetch from AMap
        if not settings.amap_key_server:
            raise HTTPException(
                503,
                "AMap server key not configured; set AMAP_KEY_SERVER in .env",
            )
        poi_cache_hits_total.labels(layer="amap").inc()
        async with AmapClient(settings.amap_key_server, settings.amap_key_server_sk) as amap:
            payload = await amap.search_around(
                location=(float(addr["lng"]), float(addr["lat"])),
                keywords="地铁站" if poi_type == "subway" else "公交站",
                radius=radius,
            )
        out[poi_type] = payload

        await redis.setex(cache_key, POI_TTL_SECONDS, json.dumps(payload, ensure_ascii=False))
        await session.execute(
            text(
                "INSERT INTO poi_cache (address_id, poi_type, payload) "
                "VALUES (:id, :t, :p) "
                "ON DUPLICATE KEY UPDATE payload = :p, fetched_at = NOW()"
            ),
            {"id": address_id, "t": f"{poi_type}:{radius}", "p": json.dumps(payload, ensure_ascii=False)},
        )
        await session.commit()

    return {"address_id": address_id, "radius": radius, "pois": out}
