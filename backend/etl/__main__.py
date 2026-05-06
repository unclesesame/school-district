"""ETL CLI entry-point.

Usage (inside container):
    python -m etl import
    python -m etl geocode [--township X] [--resume] [--limit 5000]
    python -m etl geocode-status
    python -m etl reset --yes
"""
import json
from pathlib import Path

import typer
from loguru import logger
from sqlalchemy import text

from app.config import settings
from app.database import SyncSessionLocal
from etl.geocoder import run_geocode, run_geocode_schools, status as geocode_status
from etl.importer import import_all
from etl.quota import quota_check

app = typer.Typer(add_completion=False, no_args_is_help=True)


@app.command("import")
def cmd_import(data_dir: str | None = typer.Option(None, help="Override DATA_DIR")):
    """Parse the two Excel files into MySQL (no geocoding)."""
    stats = import_all(Path(data_dir) if data_dir else None)
    logger.info("Import complete:\n" + json.dumps(stats, indent=2, ensure_ascii=False))


@app.command("geocode")
def cmd_geocode(
    township: str | None = typer.Option(None, help="Process only this 街镇"),
    resume: bool = typer.Option(False, help="Process only pending addresses"),  # noqa: ARG001 (always resumable)
    limit: int = typer.Option(5000, help="Max rows per run"),
    retry_failed: bool = typer.Option(False, help="Also retry previously failed rows"),
    only_failed: bool = typer.Option(False, help="Skip pending; process only previously failed rows"),
    prefix_pudong: bool = typer.Option(
        False,
        "--prefix-pudong",
        help="Prepend '上海市浦东新区{township}' to each address (helps for short fragments)",
    ),
):
    """Batch geocode pending addresses via AMap."""
    result = run_geocode(
        township=township,
        limit=limit,
        retry_failed=retry_failed,
        only_failed=only_failed,
        prefix_pudong=prefix_pudong,
    )
    logger.info("Geocode result:\n" + json.dumps(result, indent=2, ensure_ascii=False))


@app.command("geocode-schools")
def cmd_geocode_schools(
    limit: int = typer.Option(1000, help="Max rows per run"),
):
    """Batch geocode schools that are missing lat/lng."""
    result = run_geocode_schools(limit=limit)
    logger.info("School geocode result:\n" + json.dumps(result, indent=2, ensure_ascii=False))


@app.command("geocode-status")
def cmd_status():
    """Show geocoding progress per township."""
    s = geocode_status()
    print(json.dumps(s, indent=2, ensure_ascii=False))


@app.command("quota-check")
def cmd_quota_check(
    quota: int = typer.Option(
        None, help="Override monthly quota (defaults to AMAP_MONTHLY_QUOTA)"
    ),
    threshold: float = typer.Option(
        None, help="Alert threshold ratio (defaults to AMAP_QUOTA_ALERT_THRESHOLD)"
    ),
):
    """Report this month's AMap geocode usage and alert if above threshold.

    Designed for cron: exits 1 when usage > threshold so a wrapping shell line
    like `make quota-check || mail -s 'amap alert' ...` triggers a notification.
    Exits 0 when within budget; exits 2 on configuration error.
    """
    monthly = quota or settings.amap_monthly_quota
    th = threshold if threshold is not None else settings.amap_quota_alert_threshold
    if monthly <= 0:
        print("error: amap_monthly_quota must be > 0", flush=True)
        raise typer.Exit(2)

    result = quota_check(monthly, th)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    if result["alert"]:
        raise typer.Exit(1)


@app.command("reset")
def cmd_reset(yes: bool = typer.Option(False, "--yes", help="Confirm destructive action")):
    """Truncate all ETL-managed tables (preserves schema)."""
    if not yes:
        raise typer.BadParameter("Refusing to reset without --yes")
    with SyncSessionLocal() as session:
        session.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
        for tbl in ("geocode_failed", "poi_cache", "enrollment_zones", "addresses", "schools"):
            session.execute(text(f"TRUNCATE TABLE {tbl}"))
        session.execute(text("SET FOREIGN_KEY_CHECKS = 1"))
        session.commit()
    logger.info("All ETL tables truncated.")


if __name__ == "__main__":
    app()
