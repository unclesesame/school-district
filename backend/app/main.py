from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from loguru import logger

from app.config import settings
from app.middleware import PrometheusMiddleware
from app.routers import (
    addresses,
    compare,
    health,
    master,
    metrics,
    poi,
    schools,
    search,
    share,
    townships,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("backend starting; public_domain=%s" % settings.public_domain)
    yield
    logger.info("backend stopping")


app = FastAPI(
    title="School District API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=512)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[f"https://{settings.public_domain}", "http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
# Prometheus middleware sits *outside* gzip/cors so the duration histogram covers
# response serialization too.
app.add_middleware(PrometheusMiddleware)


@app.exception_handler(LookupError)
async def lookup_handler(_req: Request, exc: LookupError):
    return JSONResponse(
        status_code=404,
        content={"code": "NOT_FOUND", "message": str(exc) or "resource not found"},
    )


app.include_router(health.router,     prefix="/api")
app.include_router(master.router,     prefix="/api")
app.include_router(townships.router,  prefix="/api")
app.include_router(addresses.router,  prefix="/api")
app.include_router(schools.router,    prefix="/api")
app.include_router(search.router,     prefix="/api")
app.include_router(poi.router,        prefix="/api")
app.include_router(compare.router,    prefix="/api")
app.include_router(share.router,      prefix="/api")
# /metrics is the bare Prometheus convention path — NOT under /api.
app.include_router(metrics.router)
