"""AMap quota guard.

AMap enforces a *monthly* free quota (no per-day cap). We count addresses
geocoded in the current calendar month by reading ``addresses.geocode_at``
directly. The DB is the source of truth; prometheus counters reset on
process restart, the DB doesn't.

The function is pure data; the CLI in ``etl/__main__.py`` decides exit code.
"""
from sqlalchemy import text

from app.database import SyncSessionLocal


def quota_check(monthly_quota: int, threshold: float) -> dict:
    with SyncSessionLocal() as session:
        used_this_month = int(
            session.execute(
                text(
                    "SELECT COUNT(*) FROM addresses "
                    "WHERE geocode_status = 'ok' "
                    "  AND YEAR(geocode_at) = YEAR(CURDATE()) "
                    "  AND MONTH(geocode_at) = MONTH(CURDATE())"
                )
            ).scalar()
            or 0
        )
        pending_total = int(
            session.execute(
                text("SELECT COUNT(*) FROM addresses WHERE geocode_status = 'pending'")
            ).scalar()
            or 0
        )
        failed_total = int(
            session.execute(
                text("SELECT COUNT(*) FROM addresses WHERE geocode_status = 'failed'")
            ).scalar()
            or 0
        )

    ratio = used_this_month / monthly_quota if monthly_quota else 0.0
    return {
        "monthly_quota": monthly_quota,
        "threshold": threshold,
        "used_this_month": used_this_month,
        "ratio": round(ratio, 4),
        "remaining_this_month": max(monthly_quota - used_this_month, 0),
        "pending_total": pending_total,
        "failed_total": failed_total,
        "alert": ratio >= threshold,
    }
