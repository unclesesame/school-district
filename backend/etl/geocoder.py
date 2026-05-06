"""Batch geocode pending addresses and schools via AMap.

Resumable: addresses progress is per-row in addresses.geocode_status; schools
are filtered by ``lat IS NULL`` so a re-run only hits un-geocoded rows.

Throttled to 25 QPS to stay safely under AMap personal-developer limits (30 QPS).
"""
import asyncio
import json
import time

from loguru import logger
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SyncSessionLocal
from app.metrics import geocode_addresses_total
from app.services.amap import AmapClient, AmapError

QPS_BUDGET = 25
SLEEP_PER_REQ = 1.0 / QPS_BUDGET


def _fetch_pending(session: Session, township: str | None, limit: int) -> list[dict]:
    sql = (
        "SELECT id, raw_text, normalized_text, township FROM addresses "
        "WHERE geocode_status = 'pending'"
    )
    params: dict = {"n": limit}
    if township:
        sql += " AND township = :t"
        params["t"] = township
    sql += " ORDER BY id LIMIT :n"
    return [dict(r) for r in session.execute(text(sql), params).mappings().all()]


def _fetch_failed_for_retry(session: Session, township: str | None, limit: int) -> list[dict]:
    sql = (
        "SELECT a.id, a.raw_text, a.normalized_text, a.township FROM addresses a "
        "JOIN geocode_failed gf ON gf.address_id = a.id "
        "WHERE gf.attempt < 5"
    )
    params: dict = {"n": limit}
    if township:
        sql += " AND a.township = :t"
        params["t"] = township
    sql += " ORDER BY gf.last_attempt_at LIMIT :n"
    return [dict(r) for r in session.execute(text(sql), params).mappings().all()]


async def _geocode_loop(
    client: AmapClient, addrs: list[dict], session: Session, prefix_pudong: bool = False
) -> tuple[int, int]:
    ok = fail = 0
    for i, a in enumerate(addrs, start=1):
        if prefix_pudong:
            # Bare fragments like "郭家沙" need full district + township scope to disambiguate.
            target = f"上海市浦东新区{a['township'] or ''}{a['raw_text']}"
        else:
            target = a["raw_text"]  # AMap accepts the original Chinese; city scoped to 上海
        try:
            result = await client.geocode(target)
            session.execute(
                text(
                    # MySQL 8.0.46+ requires POINT(lng, lat) at the function call;
                    # ST_SRID(..., 4326) then re-orients to the SRS's lat-first axis
                    # order, so stored geometries still read back ST_X=lat, ST_Y=lng.
                    "UPDATE addresses SET "
                    "  location = ST_SRID(POINT(:lng, :lat), 4326), "
                    "  geocode_status = 'ok', "
                    "  geocode_at = NOW(), "
                    "  geocode_response = :raw "
                    "WHERE id = :id"
                ),
                {
                    "lng": result["lng"],
                    "lat": result["lat"],
                    "raw": json.dumps(result["raw"], ensure_ascii=False),
                    "id": a["id"],
                },
            )
            session.execute(
                text("DELETE FROM geocode_failed WHERE address_id = :id"), {"id": a["id"]}
            )
            ok += 1
            geocode_addresses_total.labels(status="ok").inc()
        except (AmapError, Exception) as exc:  # noqa: BLE001
            session.execute(
                text(
                    "INSERT INTO geocode_failed (address_id, attempt, last_error) "
                    "VALUES (:id, 1, :e) "
                    "ON DUPLICATE KEY UPDATE attempt = attempt + 1, "
                    "  last_error = :e, last_attempt_at = NOW()"
                ),
                {"id": a["id"], "e": str(exc)[:500]},
            )
            session.execute(
                text("UPDATE addresses SET geocode_status = 'failed' WHERE id = :id"),
                {"id": a["id"]},
            )
            fail += 1
            geocode_addresses_total.labels(status="failed").inc()
            logger.warning(f"geocode failed id={a['id']} addr={target!r}: {exc}")

        if i % 50 == 0:
            session.commit()
            logger.info(f"  progress: {i}/{len(addrs)} (ok={ok}, fail={fail})")
        time.sleep(SLEEP_PER_REQ)

    session.commit()
    return ok, fail


def run_geocode(
    township: str | None = None,
    limit: int = 5000,
    retry_failed: bool = False,
    only_failed: bool = False,
    prefix_pudong: bool = False,
) -> dict:
    if not settings.amap_key_server:
        raise RuntimeError("AMAP_KEY_SERVER is empty; populate it in .env first")

    with SyncSessionLocal() as session:
        if only_failed:
            addrs = _fetch_failed_for_retry(session, township, limit)
        else:
            addrs = _fetch_pending(session, township, limit)
            if retry_failed and len(addrs) < limit:
                addrs += _fetch_failed_for_retry(session, township, limit - len(addrs))
        if not addrs:
            return {"processed": 0, "ok": 0, "failed": 0, "remaining": 0}

        logger.info(
            f"Geocoding {len(addrs)} addresses"
            + (f" in township {township!r}" if township else "")
            + (" [prefix=上海市浦东新区]" if prefix_pudong else "")
        )

        async def _run():
            async with AmapClient(settings.amap_key_server, settings.amap_key_server_sk) as c:
                return await _geocode_loop(c, addrs, session, prefix_pudong=prefix_pudong)

        ok, fail = asyncio.run(_run())
        remaining = session.execute(
            text("SELECT COUNT(*) FROM addresses WHERE geocode_status = 'pending'")
        ).scalar()
    return {"processed": len(addrs), "ok": ok, "failed": fail, "remaining": int(remaining)}


def _fetch_pending_schools(session: Session, limit: int) -> list[dict]:
    return [
        dict(r)
        for r in session.execute(
            text(
                "SELECT id, name, township FROM schools "
                "WHERE lat IS NULL OR lng IS NULL "
                "ORDER BY id LIMIT :n"
            ),
            {"n": limit},
        )
        .mappings()
        .all()
    ]


async def _geocode_schools_loop(
    client: AmapClient, schools: list[dict], session: Session
) -> tuple[int, int]:
    ok = fail = 0
    for i, s in enumerate(schools, start=1):
        # AMap accepts the bare school name when scoped to 上海; the township
        # disambiguates names like "三林中学" that exist outside Pudong.
        target = f"上海市浦东新区{s['township'] or ''}{s['name']}".strip()
        try:
            result = await client.geocode(target)
            session.execute(
                text("UPDATE schools SET lat=:lat, lng=:lng WHERE id=:id"),
                {"lat": result["lat"], "lng": result["lng"], "id": s["id"]},
            )
            ok += 1
            geocode_addresses_total.labels(status="ok").inc()
        except (AmapError, Exception) as exc:  # noqa: BLE001
            fail += 1
            geocode_addresses_total.labels(status="failed").inc()
            logger.warning(f"school geocode failed id={s['id']} name={s['name']!r}: {exc}")

        if i % 50 == 0:
            session.commit()
            logger.info(f"  schools progress: {i}/{len(schools)} (ok={ok}, fail={fail})")
        time.sleep(SLEEP_PER_REQ)

    session.commit()
    return ok, fail


def run_geocode_schools(limit: int = 1000) -> dict:
    if not settings.amap_key_server:
        raise RuntimeError("AMAP_KEY_SERVER is empty; populate it in .env first")

    with SyncSessionLocal() as session:
        schools = _fetch_pending_schools(session, limit)
        if not schools:
            return {"processed": 0, "ok": 0, "failed": 0, "remaining": 0}

        logger.info(f"Geocoding {len(schools)} schools")

        async def _run():
            async with AmapClient(settings.amap_key_server, settings.amap_key_server_sk) as c:
                return await _geocode_schools_loop(c, schools, session)

        ok, fail = asyncio.run(_run())
        remaining = session.execute(
            text("SELECT COUNT(*) FROM schools WHERE lat IS NULL OR lng IS NULL")
        ).scalar()
    return {"processed": len(schools), "ok": ok, "failed": fail, "remaining": int(remaining)}


def status() -> dict:
    with SyncSessionLocal() as session:
        rows = session.execute(
            text(
                "SELECT geocode_status, COUNT(*) AS c FROM addresses GROUP BY geocode_status"
            )
        ).all()
        per_township = session.execute(
            text(
                "SELECT township, "
                "  SUM(geocode_status='ok')      AS ok, "
                "  SUM(geocode_status='pending') AS pending, "
                "  SUM(geocode_status='failed')  AS failed "
                "FROM addresses GROUP BY township ORDER BY township"
            )
        ).all()
    return {
        "totals": {r[0]: int(r[1]) for r in rows},
        "by_township": [
            {"township": r[0], "ok": int(r[1] or 0), "pending": int(r[2] or 0), "failed": int(r[3] or 0)}
            for r in per_township
        ],
    }
