from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import TownshipItem

router = APIRouter(tags=["townships"])


@router.get("/townships", response_model=list[TownshipItem])
async def list_townships(session: AsyncSession = Depends(get_session)) -> list[TownshipItem]:
    rows = await session.execute(
        text(
            "SELECT township, COUNT(*) AS c FROM addresses "
            "WHERE township IS NOT NULL GROUP BY township ORDER BY township"
        )
    )
    return [TownshipItem(name=r.township, address_count=r.c) for r in rows]
