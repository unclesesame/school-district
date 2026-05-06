from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import SearchHit

router = APIRouter(tags=["search"])


@router.get("/search", response_model=list[SearchHit])
async def search(
    q: str = Query(min_length=1, max_length=64),
    type: Literal["all", "address", "school"] = "all",
    limit: int = Query(default=20, le=50),
    session: AsyncSession = Depends(get_session),
) -> list[SearchHit]:
    """Lightweight server-side fallback search.

    Frontend should use fuse.js on the master GeoJSON for fuzzy/pinyin matching.
    This endpoint is only the SQL LIKE fallback when client-side index misses.
    """
    pattern = f"%{q}%"
    hits: list[SearchHit] = []

    if type in ("all", "school"):
        rows = await session.execute(
            text(
                "SELECT id, name, level, township FROM schools "
                "WHERE name LIKE :p OR name_pinyin LIKE :p LIMIT :n"
            ),
            {"p": pattern, "n": limit},
        )
        for r in rows.mappings():
            hits.append(
                SearchHit(
                    type="school",
                    id=r["id"],
                    label=r["name"],
                    sub_label=f"{r['township'] or ''} · {'小学' if r['level'] == 1 else '初中'}",
                )
            )

    if type in ("all", "address"):
        remaining = max(0, limit - len(hits))
        if remaining:
            rows = await session.execute(
                text(
                    "SELECT id, raw_text, township FROM addresses "
                    "WHERE raw_text LIKE :p OR normalized_text LIKE :p OR name_pinyin LIKE :p "
                    "LIMIT :n"
                ),
                {"p": pattern, "n": remaining},
            )
            for r in rows.mappings():
                hits.append(
                    SearchHit(
                        type="address",
                        id=r["id"],
                        label=r["raw_text"],
                        sub_label=r["township"],
                    )
                )

    return hits
