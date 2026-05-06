"""Prometheus scrape endpoint.

Note: this is the only endpoint NOT under /api/* — Prometheus convention puts
the scrape target at the bare /metrics path. Caddy is fine to proxy it through.
"""
from fastapi import APIRouter, Response
from prometheus_client import CONTENT_TYPE_LATEST, REGISTRY, generate_latest

router = APIRouter(tags=["metrics"])


@router.get("/metrics")
def metrics() -> Response:
    return Response(content=generate_latest(REGISTRY), media_type=CONTENT_TYPE_LATEST)
