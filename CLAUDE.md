# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A map-based web app that turns the two raw Pudong enrollment-zone Excel files into an
interactive school-district lookup tool. See [`feature.md`](./feature.md) and
[`design.md`](./design.md) for what we are building and why.

## Layout

```
.
├── 2026小学招生地段公示.xlsx       data; treat as source-of-truth, never edit
├── 2026浦东初中招生地段公示.xlsx
├── feature.md, design.md          binding specs
├── docker-compose.yml             mysql + redis + backend (+ etl + caddy + frontend later)
├── Caddyfile                      reverse proxy + auto HTTPS (single-VPS deploy)
├── Makefile                       common dev tasks: make up | migrate | import | geocode
└── backend/
    ├── app/                       FastAPI service (async)
    │   ├── main.py                middleware + router registration
    │   ├── config.py              pydantic-settings; reads env / .env
    │   ├── database.py            async + sync engines (asyncmy / pymysql)
    │   ├── models.py              SQLAlchemy 2.0 ORM
    │   ├── schemas.py             pydantic v2 response models
    │   ├── routers/               one file per resource
    │   └── services/amap.py       AMap Web Service client (geocode + POI), tenacity retry, sk signing
    ├── etl/                       sync Excel → MySQL pipeline, exposed as `python -m etl ...`
    │   ├── normalize.py           **D5 lives here** — normalize 对口地段 strings before join
    │   ├── reader.py              openpyxl reader; rebuilds 序号 because middle-school file uses =ROW()-1
    │   ├── importer.py            upsert schools/addresses/enrollment_zones
    │   └── geocoder.py            batch AMap geocoding, throttled to 25 QPS, resumable
    ├── alembic/                   schema migrations; 0001 mirrors design.md §3
    └── tests/                     pytest; the high-risk one is test_normalize.py
```

## Common commands

```bash
make up               # mysql + redis + backend
make migrate          # alembic upgrade head
make import           # excel → mysql (idempotent, no API calls)
make geocode          # AMap geocoding; respects daily quota; resumable
make geocode TOWNSHIP="上钢新村街道"
make test             # pytest in backend container
```

Containers run from `backend/Dockerfile`; the `etl` service shares the same image but is
gated by `profiles: ["tools"]` so it never auto-starts. Trigger it via
`docker compose --profile tools run --rm etl ...` (or the Makefile shortcuts).

## Conventions worth knowing

- **Address join key is `addresses.normalized_text`, never `community_name`** — see D1 in
  design.md. Two Excel files give the same address different community labels.
- **Normalization is a one-way function**: don't try to make it round-trippable. Tests in
  `tests/test_normalize.py` enumerate the variants we care about; add new ones there.
- **Two DB URLs**: `database_url_async` (asyncmy) for FastAPI, `database_url_sync`
  (pymysql) for Alembic and ETL. Don't mix them.
- **AMap key separation is mandatory**: `AMAP_KEY_WEB` in the browser bundle, `AMAP_KEY_SERVER`
  + `AMAP_KEY_SERVER_SK` only in backend. Never ship the server key to the frontend.
- **MySQL spatial column**: `addresses.location` is `POINT SRID 4326`. SQLAlchemy has no
  native MySQL spatial type, so reads/writes go through raw SQL.
  **Writes use `ST_SRID(POINT(:lng, :lat), 4326)`** — `POINT()` itself is long-lat
  ordered; MySQL 8.0.46+ rejects `POINT(:lat, :lng)` with `latitude X out of range`.
  After `ST_SRID` reorients to the SRS axis order, **reads still use
  `ST_X(...) AS lat, ST_Y(...) AS lng`** (or the SRID-aware `ST_Latitude` /
  `ST_Longitude`, which is preferred for new code). There's no SPATIAL INDEX on
  `location` — see migration 0001 comment for why.
- **`v_master` view** is the F4 deliverable — query it for the joined elementary+middle
  picture rather than re-deriving the join in Python.
