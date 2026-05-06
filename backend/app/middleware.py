"""HTTP-level Prometheus instrumentation.

Wraps every request with:
  * http_requests_total{method, path, status_class}
  * http_request_duration_seconds{method, path}

`path` is FastAPI's *route template* (e.g. "/api/addresses/{address_id}") to
keep label cardinality bounded. Unmatched routes fall back to "<unmatched>"
for the same reason.
"""
import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.metrics import http_request_duration_seconds, http_requests_total, status_class


class PrometheusMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Don't observe scrape requests against themselves — keeps the histogram
        # honest and avoids feedback loops if Prometheus polls aggressively.
        if request.url.path == "/metrics":
            return await call_next(request)

        started = time.monotonic()
        status = 500
        response: Response | None = None
        try:
            response = await call_next(request)
            status = response.status_code
            return response
        finally:
            duration = time.monotonic() - started
            route = request.scope.get("route")
            # `route.path` is the template form ("/api/addresses/{address_id}").
            path = getattr(route, "path", None) or "<unmatched>"
            method = request.method
            http_requests_total.labels(
                method=method, path=path, status_class=status_class(status)
            ).inc()
            http_request_duration_seconds.labels(method=method, path=path).observe(duration)
