"""Prometheus metrics — module-level singletons.

Imported lazily by the routes / clients that emit metrics, so importing this
module is safe even when prometheus_client isn't strictly needed yet.

Design notes
------------
- We use the default global REGISTRY (no custom collector). One process == one
  registry; multi-process workers (gunicorn) would need PROMETHEUS_MULTIPROC_DIR.
  Single-uvicorn-worker is what the docker-compose ships, so default is fine.
- HTTP path label uses FastAPI's *route template* ("/api/addresses/{address_id}")
  not the raw path, otherwise every distinct id explodes label cardinality.
- AMap labels are kept low-cardinality on purpose: api ∈ {geocode, search_around},
  status ∈ {ok, error}. The error reason is in logs, not metrics.
"""
from prometheus_client import Counter, Histogram

# AMap outbound calls
amap_requests_total = Counter(
    "amap_requests_total",
    "Total AMap Web-Service API requests by endpoint and outcome",
    ("api", "status"),
)
amap_request_duration_seconds = Histogram(
    "amap_request_duration_seconds",
    "AMap request wall-clock duration",
    ("api",),
    buckets=(0.1, 0.25, 0.5, 1, 2, 5, 10),
)

# POI cache layer hits — answers "is the cache effective?"
poi_cache_hits_total = Counter(
    "poi_cache_hits_total",
    "POI cache hits by layer (redis | mysql | amap)",
    ("layer",),
)

# ETL geocoder progress (visible to /metrics scrape AND used by quota-check)
geocode_addresses_total = Counter(
    "geocode_addresses_total",
    "Addresses processed by the ETL geocoder by outcome",
    ("status",),
)

# HTTP server side
http_requests_total = Counter(
    "http_requests_total",
    "FastAPI HTTP requests by method, route template, and status class",
    ("method", "path", "status_class"),
)
http_request_duration_seconds = Histogram(
    "http_request_duration_seconds",
    "FastAPI HTTP request duration",
    ("method", "path"),
    buckets=(0.005, 0.025, 0.1, 0.25, 0.5, 1, 2.5, 5),
)


def status_class(status_code: int) -> str:
    """Group by status class to keep label cardinality small."""
    if 200 <= status_code < 300:
        return "2xx"
    if 300 <= status_code < 400:
        return "3xx"
    if 400 <= status_code < 500:
        return "4xx"
    if 500 <= status_code < 600:
        return "5xx"
    return "other"
