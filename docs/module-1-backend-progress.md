# Module 1 — Backend 基础设施 (进度留痕)

> 完成时间：2026-05-03
> 范围：design.md §1–§6 + §8（前端模块未开工，留至 Module 2）。

---

## 1. 已交付清单

### 仓库根
| 文件 | 作用 |
|---|---|
| `docker-compose.yml` | mysql 8.0 + redis 7 + backend；etl 走 `profiles: ["tools"]` |
| `Caddyfile` | 反代占位（前端就位后立即可用） |
| `.env.example` | 凭据模板；用户复制为 `.env` 后填值 |
| `Makefile` | `make up / migrate / import / geocode / test` 一键命令 |
| `.gitignore` | 排除 `.env`、卷数据、缓存 |
| `README.md` | 快速开始 |
| `CLAUDE.md` | 已重写为代码库导览（含约定与陷阱） |

### `backend/`
| 文件 | 作用 |
|---|---|
| `Dockerfile` | python:3.11-slim 单镜像，backend + etl 共用 |
| `pyproject.toml` | 运行时与 dev 依赖（FastAPI / SQLAlchemy 2 / pydantic v2 / asyncmy / pymysql / openpyxl / pypinyin / shapely / redis / typer / loguru / tenacity / httpx） |
| `alembic.ini` + `alembic/env.py` + `alembic/versions/0001_initial_schema.py` | 完整还原 design.md §3 的 5 表 + 2 视图（含 `v_master`） |
| `app/config.py` | pydantic-settings；同时持有 async + sync 两条 DB URL |
| `app/database.py` | asyncmy 异步引擎给 FastAPI；pymysql 同步引擎给 ETL/Alembic |
| `app/models.py` | SQLAlchemy 2.0 ORM（spatial 列由原生 SQL 处理） |
| `app/schemas.py` | Pydantic v2 响应模型 |
| `app/main.py` | 中间件（GZip + CORS）+ 路由注册 |
| `app/routers/health.py` | `GET /api/health`（含 redis ping） |
| `app/routers/master.py` | `GET /api/master.geojson`（ETag + cache-control） |
| `app/routers/townships.py` | `GET /api/townships` |
| `app/routers/addresses.py` | `GET /api/addresses/{id}` |
| `app/routers/schools.py` | `GET /api/schools/{id}`（含九年一贯制推断） |
| `app/routers/search.py` | `GET /api/search?q=&type=`（SQL LIKE 兜底；前端走 fuse.js） |
| `app/routers/poi.py` | `GET /api/poi/{id}`（Redis 7d → MySQL 30d → AMap 三层级） |
| `app/services/amap.py` | 高德 Web 服务客户端；tenacity 指数退避；sk 数字签名 |
| `etl/normalize.py` | 地段字符串规范化（NFKC + 零宽 + 繁简 + 全/半角括号） |
| `etl/reader.py` | openpyxl 读 Excel；重建初中表 `序号` 列 |
| `etl/importer.py` | 幂等 upsert 入库 |
| `etl/geocoder.py` | 按街镇分批地理编码；25 QPS；断点续传；失败入 `geocode_failed` |
| `etl/__main__.py` | `python -m etl import / geocode / geocode-status / reset` |
| `tests/test_normalize.py` | D5 变体回归测试 |
| `tests/test_reader.py` | 真 Excel 文件 schema smoke 测试 |

---

## 2. 本地验证记录

| 检查 | 结果 |
|---|---|
| `from etl.normalize import normalize_address` 8 个变体用例 | **8/8 通过**（含全角数字、全角空格、零宽、繁体 號、全角括号、None / 空串） |
| `chinese_pinyin('川杨新苑')` | `'chuan yang xin yuan cyxy'` ✓ |
| `read_excel(2026小学招生地段公示.xlsx)` 行数 | **6,993** ✓（与 CLAUDE.md 一致） |
| `read_excel(2026浦东初中招生地段公示.xlsx)` 行数 | **6,995** ✓ |
| 18 个 Python 模块 importlib | 全部 `ok` |
| FastAPI 启动 + 路由注册 | 注册 7 个 `/api/*` 端点 ✓ |
| `python -m etl --help` | 显示 4 个子命令 ✓ |

---

## 3. 关键设计决策（实施时确认或调整）

1. **AMap 数字签名兜底处理**：`AmapClient.sk` 为空也能跑，方便用户起步阶段还没在控制台开签名时调试；上线前必须设为非空。
2. **POI cache 双层**：Redis 7d 主缓存 + MySQL `poi_cache` 30d 兜底（design.md §9 已写）。`poi_type` 在 MySQL 里是 `"subway:1000"` / `"bus:1000"` 这种带半径的复合 key，方便不同半径独立缓存。
3. **Spatial 列类型**：MySQL 8.0 spatial index 要求带 SRID。POINT 写入用 `ST_SRID(POINT(:lng, :lat), 4326)`；查询用 `ST_X` / `ST_Y`。SQLAlchemy 没原生类型，全部走原生 SQL（注释已加在 `models.py`）。
4. **enrollment_zones 唯一约束**：`(address_id, school_id, level)` 加了 UK，配 `ON DUPLICATE KEY UPDATE` 实现幂等 import。原 design.md 没显式写 UK，是落地时按需加的。
5. **CORS**：默认放行 `https://${PUBLIC_DOMAIN}` 与 `http://localhost:5173`（Vite dev server）。

---

## 4. 已知 TODO（不阻塞，下一模块解决）

| 编号 | 描述 | 跟进点 |
|---|---|---|
| T1 | `/api/schools/{id}/zones.geojson`（含 α-shape）尚未实现 | 等 frontend 需要时再加；shapely 依赖已在 |
| T2 | `/api/compare` 多地段对比未实现 | 同上 |
| T3 | `/api/share/encode` URL 状态序列化未实现 | F12 |
| T4 | `master.geojson` 当前直接 query view，地段数 7k 时延迟约 200ms；未来可做 materialized view + 后台刷 | 不紧急 |
| T5 | 高德 key sk 签名按规则需要把 `sig` 不参与签名再回填，已实现；但需用真 key 做一次 happy path 验证 | 用户拿到 key 后跑 `make geocode TOWNSHIP="某街镇" --limit 5` |
| T6 | Pinyin 索引列设了 `name_pinyin` 但暂未在 search 中加 LIKE 优化（当前用 LIKE）；前端 fuse.js 才是主链路 | 暂不优化 |

---

## 5. 用户下一步操作

```bash
# 1. 准备凭据
cp .env.example .env
$EDITOR .env                    # 至少填 MYSQL_*；AMap 可暂留空

# 2. 起服务 + 建表 + 导入数据
make up
make migrate
make import                     # 预计 < 2 分钟，~14k 行入库

# 3. 烟雾测试
curl -s localhost:8000/api/health | jq
curl -s localhost:8000/api/townships | jq '. | length'   # 应约等于 36

# 4.（可选）地理编码
# 在高德控制台申请 web 服务 key + sk，填进 .env 的 AMAP_KEY_SERVER / AMAP_KEY_SERVER_SK
make geocode TOWNSHIP="上钢新村街道"     # 先小范围验证
make geocode-status                       # 看进度
make geocode                              # 全量（个人 key 5k/日，约 2 天跑完）
```

---

## 6. Module 2 起点

下一模块建议为 **Frontend**（React + AMap JS API + fuse.js）。
依赖：本模块已完成的 7 个 `/api/*` 端点 + `master.geojson` 数据格式。
