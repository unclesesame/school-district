"""Import both Excel files into MySQL.

Idempotent: re-running upserts schools and addresses; enrollment_zones uses
(address_id, school_id, level) as a natural key.
"""
from collections import Counter
from pathlib import Path

from loguru import logger
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SyncSessionLocal
from etl.normalize import chinese_pinyin, normalize_address, normalize_school_name
from etl.reader import read_excel


def _upsert_school(session: Session, name: str, level: int, township: str | None) -> int:
    pinyin = chinese_pinyin(name)
    session.execute(
        text(
            "INSERT INTO schools (name, level, township, name_pinyin) "
            "VALUES (:n, :l, :t, :p) "
            "ON DUPLICATE KEY UPDATE township=COALESCE(:t, township), name_pinyin=:p"
        ),
        {"n": name, "l": level, "t": township, "p": pinyin},
    )
    sid = session.execute(
        text("SELECT id FROM schools WHERE name=:n AND level=:l"), {"n": name, "l": level}
    ).scalar()
    return int(sid)


def _upsert_address(
    session: Session, raw: str, normalized: str, township: str | None, community_pinyin: str
) -> int:
    session.execute(
        text(
            "INSERT INTO addresses (raw_text, normalized_text, township, name_pinyin) "
            "VALUES (:raw, :norm, :t, :p) "
            "ON DUPLICATE KEY UPDATE "
            "  township = COALESCE(:t, township), "
            "  name_pinyin = CASE WHEN name_pinyin IS NULL OR name_pinyin = '' THEN :p ELSE name_pinyin END"
        ),
        {"raw": raw, "norm": normalized, "t": township, "p": community_pinyin},
    )
    aid = session.execute(
        text("SELECT id FROM addresses WHERE normalized_text = :n"), {"n": normalized}
    ).scalar()
    return int(aid)


def _insert_zone(
    session: Session,
    address_id: int,
    school_id: int,
    level: int,
    community_name: str | None,
    notes: str | None,
    source_row: int,
) -> None:
    session.execute(
        text(
            "INSERT INTO enrollment_zones "
            "  (address_id, school_id, level, community_name, notes, source_row) "
            "VALUES (:a, :s, :l, :c, :n, :r) "
            "ON DUPLICATE KEY UPDATE "
            "  community_name = VALUES(community_name), "
            "  notes = VALUES(notes), "
            "  source_row = VALUES(source_row)"
        ),
        {"a": address_id, "s": school_id, "l": level, "c": community_name, "n": notes, "r": source_row},
    )


def import_all(data_dir: Path | None = None) -> dict:
    base = data_dir or Path(settings.data_dir)
    primary_path = base / settings.primary_excel
    middle_path = base / settings.middle_excel
    if not primary_path.exists() or not middle_path.exists():
        raise FileNotFoundError(
            f"Excel files not found in {base}. Expected:\n  {primary_path}\n  {middle_path}"
        )

    stats: Counter[str] = Counter()
    sources = [(primary_path, 1), (middle_path, 6)]

    with SyncSessionLocal() as session:
        for path, level in sources:
            logger.info(f"Importing {path.name} (level={level})")
            for row in read_excel(path, level_hint=level):
                stats[f"rows_l{level}"] += 1
                school_id = _upsert_school(
                    session, normalize_school_name(row.school_name), row.level, row.township
                )
                normalized = normalize_address(row.address)
                if not normalized:
                    stats["skipped_blank_address"] += 1
                    continue
                community_pinyin = chinese_pinyin(row.community_name or "")
                address_id = _upsert_address(
                    session, row.address, normalized, row.township, community_pinyin
                )
                _insert_zone(
                    session, address_id, school_id, row.level, row.community_name, row.notes, row.source_row
                )
                if stats[f"rows_l{level}"] % 500 == 0:
                    session.commit()
                    logger.info(f"  ... {stats[f'rows_l{level}']} rows committed")
            session.commit()

        # final tallies via SQL truth
        stats["schools_total"] = session.execute(text("SELECT COUNT(*) FROM schools")).scalar()
        stats["addresses_total"] = session.execute(text("SELECT COUNT(*) FROM addresses")).scalar()
        stats["zones_total"] = session.execute(text("SELECT COUNT(*) FROM enrollment_zones")).scalar()
        stats["pending_geocode"] = session.execute(
            text("SELECT COUNT(*) FROM addresses WHERE geocode_status = 'pending'")
        ).scalar()

    return dict(stats)
