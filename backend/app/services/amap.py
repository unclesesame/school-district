"""AMap (高德) Web Service API client.

Reference:
    Geocoding: https://restapi.amap.com/v3/geocode/geo
    POI around: https://restapi.amap.com/v5/place/around

Always uses digital signature (sk) when configured to prevent abuse.

Metrics
-------
The public methods (``geocode`` / ``search_around``) wrap the retry-decorated
``_*_impl`` so each *logical call* counts once — not once per retry attempt.
"""
import hashlib
import time
from typing import Any
from urllib.parse import urlencode

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.metrics import amap_request_duration_seconds, amap_requests_total


class AmapError(RuntimeError):
    pass


def _sign(params: dict[str, Any], sk: str) -> str:
    sorted_qs = urlencode(sorted(params.items()), doseq=True)
    return hashlib.md5((sorted_qs + sk).encode("utf-8")).hexdigest()


class AmapClient:
    def __init__(self, key: str, sk: str = "", timeout: float = 10.0) -> None:
        if not key:
            raise ValueError("AMap server key is required")
        self._key = key
        self._sk = sk
        self._client = httpx.AsyncClient(timeout=timeout)

    async def __aenter__(self) -> "AmapClient":
        return self

    async def __aexit__(self, *_exc) -> None:
        await self._client.aclose()

    def _params(self, **kwargs: Any) -> dict[str, Any]:
        params = {"key": self._key, **{k: v for k, v in kwargs.items() if v is not None}}
        if self._sk:
            params["sig"] = _sign(params, self._sk)
        return params

    async def geocode(self, address: str, city: str = "上海") -> dict[str, Any]:
        return await self._observed("geocode", self._geocode_impl(address, city))

    async def search_around(
        self,
        location: tuple[float, float],
        keywords: str,
        radius: int = 1000,
        page_size: int = 20,
    ) -> list[dict[str, Any]]:
        return await self._observed(
            "search_around",
            self._search_around_impl(location, keywords, radius, page_size),
        )

    async def _observed(self, api: str, coro):
        """Time the whole call (incl. retries) and count it once at the end."""
        started = time.monotonic()
        try:
            result = await coro
        except Exception:
            amap_requests_total.labels(api=api, status="error").inc()
            amap_request_duration_seconds.labels(api=api).observe(time.monotonic() - started)
            raise
        amap_requests_total.labels(api=api, status="ok").inc()
        amap_request_duration_seconds.labels(api=api).observe(time.monotonic() - started)
        return result

    @retry(
        retry=retry_if_exception_type((httpx.HTTPError, AmapError)),
        wait=wait_exponential(multiplier=1, min=1, max=8),
        stop=stop_after_attempt(3),
        reraise=True,
    )
    async def _geocode_impl(self, address: str, city: str) -> dict[str, Any]:
        """Geocode a Chinese address. Returns {lng, lat, level, formatted_address, raw}.

        Raises AmapError if the address can't be resolved.
        """
        url = "https://restapi.amap.com/v3/geocode/geo"
        resp = await self._client.get(url, params=self._params(address=address, city=city))
        resp.raise_for_status()
        data = resp.json()
        if data.get("status") != "1":
            raise AmapError(f"AMap geocode failed: {data.get('info')} ({data.get('infocode')})")
        geocodes = data.get("geocodes") or []
        if not geocodes:
            raise AmapError(f"AMap returned 0 geocodes for: {address}")
        g = geocodes[0]
        lng_str, lat_str = g["location"].split(",")
        return {
            "lng": float(lng_str),
            "lat": float(lat_str),
            "level": g.get("level"),
            "formatted_address": g.get("formatted_address"),
            "raw": g,
        }

    @retry(
        retry=retry_if_exception_type((httpx.HTTPError, AmapError)),
        wait=wait_exponential(multiplier=1, min=1, max=8),
        stop=stop_after_attempt(3),
        reraise=True,
    )
    async def _search_around_impl(
        self,
        location: tuple[float, float],
        keywords: str,
        radius: int,
        page_size: int,
    ) -> list[dict[str, Any]]:
        """Search POIs around a coordinate. Returns simplified list."""
        url = "https://restapi.amap.com/v5/place/around"
        params = self._params(
            location=f"{location[0]},{location[1]}",
            keywords=keywords,
            radius=radius,
            page_size=page_size,
            show_fields="business",
        )
        resp = await self._client.get(url, params=params)
        resp.raise_for_status()
        data = resp.json()
        if data.get("status") != "1":
            raise AmapError(f"AMap around search failed: {data.get('info')}")
        items = data.get("pois", []) or []
        out = []
        for it in items:
            loc = it.get("location", "")
            try:
                lng_str, lat_str = loc.split(",")
                lng, lat = float(lng_str), float(lat_str)
            except ValueError:
                lng = lat = None
            out.append(
                {
                    "id": it.get("id"),
                    "name": it.get("name"),
                    "address": it.get("address"),
                    "type": it.get("type"),
                    "distance": int(it["distance"]) if it.get("distance") else None,
                    "lng": lng,
                    "lat": lat,
                }
            )
        return out
