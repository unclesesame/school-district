"""F12: URL state share.

Encode a frontend state object into a short token; decode by token. The state is
treated as opaque JSON. Tokens are content-addressed (blake2b → 12 hex chars), so
identical states reuse the same row.
"""
import hashlib
import json

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.schemas import ShareDecodeResponse, ShareEncodeRequest, ShareEncodeResponse

router = APIRouter(tags=["share"])

MAX_PAYLOAD_BYTES = 8 * 1024


def _make_token(payload: bytes) -> str:
    return hashlib.blake2b(payload, digest_size=6).hexdigest()  # 12 hex chars


@router.post("/share/encode", response_model=ShareEncodeResponse)
async def share_encode(
    body: ShareEncodeRequest, session: AsyncSession = Depends(get_session)
) -> ShareEncodeResponse:
    raw = json.dumps(body.state, ensure_ascii=False, sort_keys=True).encode("utf-8")
    if len(raw) > MAX_PAYLOAD_BYTES:
        raise HTTPException(413, f"state too large ({len(raw)} > {MAX_PAYLOAD_BYTES} bytes)")
    token = _make_token(raw)
    await session.execute(
        text(
            "INSERT INTO shares (token, payload) VALUES (:t, CAST(:p AS JSON)) "
            "ON DUPLICATE KEY UPDATE payload = CAST(:p AS JSON)"
        ),
        {"t": token, "p": raw.decode("utf-8")},
    )
    await session.commit()
    return ShareEncodeResponse(token=token)


@router.get("/share/decode/{token}", response_model=ShareDecodeResponse)
async def share_decode(
    token: str, session: AsyncSession = Depends(get_session)
) -> ShareDecodeResponse:
    if len(token) > 16 or not token.isalnum():
        raise HTTPException(400, "invalid token")
    row = (
        await session.execute(
            text("SELECT token, payload FROM shares WHERE token = :t"), {"t": token}
        )
    ).mappings().first()
    if row is None:
        raise HTTPException(404, "share not found")
    payload = row["payload"]
    if isinstance(payload, str):
        payload = json.loads(payload)
    return ShareDecodeResponse(token=row["token"], state=payload)
