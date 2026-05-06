# 学区房地图 Web 应用 — 详细设计文档

> 配套文件：[`feature.md`](./feature.md)（功能需求）。本文档描述"怎么做"（How）。

---

## 0. 设计约束（来自需求方）

| # | 约束 |
|---|---|
| C1 | 数据库：MySQL 8.0 |
| C2 | 部署：Docker（docker-compose） |
| C3 | 前端 React，后端 Python FastAPI |
| C4 | 优先使用高德地图免费额度；如有日限额按街镇等维度分批入库 |
| C5 | 若免费额度不足，须给出高德 API key 的具体申请预算与方案 |
| C6 | 缓存层：Redis（POI / 地理编码结果） |
| C7 | 部署形态：单机 VPS（个人/小型） |

---

## 1. 总体架构

### 1.1 架构图

```
┌──────────────────────────────────────────────────────────────────┐
│                         浏览器 (用户)                            │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  React SPA                                                 │  │
│  │  ├ AMap JS SDK (地图渲染、控件、标注)                      │  │
│  │  ├ fuse.js (本地搜索索引：学校/小区/地段)                  │  │
│  │  └ IndexedDB (master.geojson 24h 缓存)                    │  │
│  └────────────────────────────────────────────────────────────┘  │
└────────────┬───────────────────────────────────┬─────────────────┘
             │ HTTPS                             │ HTTPS (JS API)
             ▼                                   ▼
┌──────────────────────────┐         ┌──────────────────────────┐
│      Caddy (反代)        │         │   高德 lbs.amap.com      │
│  80/443 → frontend       │         │   - JS API (Web 端 key)  │
│  /api/*  → backend:8000  │         └──────────────────────────┘
└────┬───────────────┬─────┘                        ▲
     ▼               ▼                              │ httpx
┌─────────┐    ┌────────────────────────────┐       │
│Frontend │    │  FastAPI backend           │───────┘
│(nginx + │    │  (Uvicorn, async)          │   Web 服务 key + sk
│静态文件)│    │                            │
└─────────┘    │  ┌──────┐  ┌────────────┐  │
               │  │SQL   │  │POI 代理 +  │  │
               │  │Alch. │  │签名 + cache│  │
               │  └──┬───┘  └──┬─────────┘  │
               └─────┼─────────┼────────────┘
                     ▼         ▼
              ┌──────────┐  ┌─────────┐
              │ MySQL 8  │  │ Redis 7 │
              │ + spatial│  │ 缓存    │
              └────┬─────┘  └─────────┘
                   ▲
                   │ ETL (oneshot 容器, 与 backend 同镜像)
                   │
              ┌────┴──────────────────────────────┐
              │ Excel → 规范化 → 唯一地段 →       │
              │ AMap 地理编码（按街镇分批）→     │
              │ MySQL → master_view              │
              └──────────────────────────────────┘
```

### 1.2 数据流

| 场景 | 路径 |
|---|---|
| 首屏加载 | 浏览器 → Caddy → frontend(静态) → fetch `/api/master.geojson` → backend → MySQL → 浏览器 IndexedDB |
| 地图渲染、放缩 | 浏览器 → AMap JS SDK 直连高德（不经后端） |
| 搜索（学校/小区/地段） | 浏览器内 fuse.js 本地索引（无网络） |
| 选中地段查看 POI | 浏览器 → backend `/api/poi/{id}` → Redis 命中即返回；否则 backend 调高德 → 写 Redis + MySQL `poi_cache` → 返回 |
| 学校学区边界 | 浏览器 → backend `/api/schools/{id}/zones.geojson` → Redis 命中或 shapely 计算 |
| 离线 ETL | 开发者运行 `docker compose run --rm etl ...` |

### 1.3 核心原则

1. **地图渲染零成本**：AMap JS SDK 加载本身不消耗 Web 服务额度，只算 PV，30 万/日免费。
2. **业务数据自托管**：所有学区数据落到 MySQL，前端拿全量 GeoJSON，避免重复调高德。
3. **POI 必须走后端代理**：Web 服务 key 不能暴露到前端；必须在后端配 sk 数字签名防盗刷。
4. **搜索本地化**：6,996 条数据完全可前端索引，不浪费高德 input tips 配额。

---

## 2. 技术栈与版本

| 层 | 选型 | 版本 | 选型理由 |
|---|---|---|---|
| 前端框架 | React | 18.x | 生态稳定 |
| 构建 | Vite | 5.x | 启动快、HMR 友好 |
| 语言 | TypeScript | 5.x | 类型安全 |
| 状态管理 | Zustand | 4.x | 比 Redux 轻 90%，store 心智简单 |
| 样式 | Tailwind CSS | 3.x | 移动端响应式开发快 |
| 地图 | AMap JS API | 2.0 | 用户指定 |
| 模糊搜索 | fuse.js + pinyin-pro | latest | fuse.js 模糊；pinyin-pro 生成搜索文本时同时含汉字与拼音首字母 |
| 后端 | FastAPI | 0.110+ | 异步、OpenAPI 自动生成 |
| Python | CPython | 3.11 | 性能与生态平衡 |
| ORM | SQLAlchemy | 2.0 | 新版 typed query；async 支持 |
| 数据校验 | Pydantic | v2 | 高性能 |
| 迁移 | Alembic | 1.13+ | SQLAlchemy 官方搭档 |
| HTTP 客户端 | httpx | latest | 异步，原生支持 timeout/retry hook |
| 重试 | tenacity | latest | 指数退避 + jitter |
| 几何 | shapely | 2.x | α-shape / 凸包计算 |
| 数据库 | MySQL | 8.0 | 用户指定；SRID-aware spatial index |
| 缓存 | Redis | 7-alpine | POI、α-shape 缓存 |
| ETL | pandas + openpyxl + pypinyin | latest | 处理 7k 行轻量 |
| 容器 | Docker + Compose | v2 | 用户指定 |
| 反代 | Caddy | 2.x | 自动 HTTPS（Let's Encrypt），单机最省心 |
| 监控（可选） | Prometheus + Grafana 或 Uptime Kuma | latest | MVP 可只装 Uptime Kuma |
| 日志 | loguru → 宿主机文件 | latest | 单机 VPS 不引入 ELK |

---

## 3. MySQL 数据库设计

### 3.1 表结构

```sql
-- 学校
CREATE TABLE schools (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(255) NOT NULL,
  level           TINYINT NOT NULL COMMENT '1=小学, 6=初中',
  township        VARCHAR(64),
  name_pinyin     VARCHAR(255) COMMENT '搜索用，含全拼+首字母',
  -- 学校自身坐标可选；优先用 ETL 阶段地理编码学校名得到
  lat             DECIMAL(10,7),
  lng             DECIMAL(10,7),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_name_level (name, level),
  KEY idx_level_township (level, township),
  KEY idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 对口地段（去重后唯一）
CREATE TABLE addresses (
  id                BIGINT AUTO_INCREMENT PRIMARY KEY,
  raw_text          VARCHAR(512) NOT NULL COMMENT '原始 Excel 中的文本',
  normalized_text   VARCHAR(512) NOT NULL COMMENT '规范化后用于 join',
  township          VARCHAR(64),
  -- MySQL 8.0 spatial 必须带 SRID 才能用 spatial index
  location          POINT SRID 4326,
  geocode_status    ENUM('pending','ok','failed') DEFAULT 'pending',
  geocode_at        TIMESTAMP NULL,
  geocode_provider  VARCHAR(32) DEFAULT 'amap',
  geocode_response  JSON COMMENT '原始响应留存以便调试',
  name_pinyin       VARCHAR(512),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_normalized (normalized_text),
  KEY idx_township (township),
  KEY idx_geocode_status (geocode_status),
  SPATIAL INDEX idx_location (location)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 招生关系（核心 N:M）
CREATE TABLE enrollment_zones (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  address_id      BIGINT NOT NULL,
  school_id       BIGINT NOT NULL,
  level           TINYINT NOT NULL COMMENT '1=小学, 6=初中',
  community_name  VARCHAR(255) COMMENT '该表中的小区名（可能两表不一致）',
  notes           TEXT COMMENT '情况说明，原文保留',
  source_row      INT COMMENT '原 Excel 行号，便于审计',
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_address_level (address_id, level),
  KEY idx_school (school_id),
  CONSTRAINT fk_ez_addr FOREIGN KEY (address_id) REFERENCES addresses(id),
  CONSTRAINT fk_ez_school FOREIGN KEY (school_id) REFERENCES schools(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- POI 长期兜底缓存（Redis miss 时查这里）
CREATE TABLE poi_cache (
  address_id    BIGINT NOT NULL,
  poi_type      VARCHAR(32) NOT NULL COMMENT 'subway / bus',
  payload       JSON NOT NULL,
  fetched_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (address_id, poi_type),
  CONSTRAINT fk_poi_addr FOREIGN KEY (address_id) REFERENCES addresses(id)
) ENGINE=InnoDB;

-- 失败地段（人工 review）
CREATE TABLE geocode_failed (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  address_id      BIGINT NOT NULL,
  attempt         INT DEFAULT 0,
  last_error      TEXT,
  last_attempt_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gf_addr FOREIGN KEY (address_id) REFERENCES addresses(id)
) ENGINE=InnoDB;
```

### 3.2 视图

```sql
-- 九年一贯制：同名学校在 schools 中既有 level=1 又有 level=6
CREATE OR REPLACE VIEW v_nine_year_schools AS
SELECT s1.name AS school_name, s1.id AS primary_id, s2.id AS middle_id
FROM schools s1
JOIN schools s2 ON s1.name = s2.name AND s1.level = 1 AND s2.level = 6;

-- F4 主表：地段 ↔ 小学+初中 一行展开
CREATE OR REPLACE VIEW v_master AS
SELECT
  a.id                                      AS address_id,
  a.raw_text                                AS address,
  a.township,
  ST_X(a.location)                          AS lng,
  ST_Y(a.location)                          AS lat,
  ez1.school_id                             AS primary_school_id,
  s1.name                                   AS primary_school_name,
  ez1.community_name                        AS primary_community_name,
  ez1.notes                                 AS primary_notes,
  ez6.school_id                             AS middle_school_id,
  s6.name                                   AS middle_school_name,
  ez6.community_name                        AS middle_community_name,
  ez6.notes                                 AS middle_notes,
  CASE WHEN s1.name = s6.name THEN 1 ELSE 0 END AS is_nine_year,
  CASE WHEN ez1.community_name <> ez6.community_name
            AND ez1.community_name IS NOT NULL
            AND ez6.community_name IS NOT NULL
       THEN 1 ELSE 0 END                    AS name_conflict
FROM addresses a
LEFT JOIN enrollment_zones ez1 ON ez1.address_id = a.id AND ez1.level = 1
LEFT JOIN schools s1            ON s1.id = ez1.school_id
LEFT JOIN enrollment_zones ez6 ON ez6.address_id = a.id AND ez6.level = 6
LEFT JOIN schools s6            ON s6.id = ez6.school_id
WHERE a.geocode_status = 'ok';
```

> 视图实时算成本可控（7k 行 + 索引）。如未来变慢，可改为定时刷的物化表。

### 3.3 字段映射表（Excel → DB）

| Excel 列 | 表 / 字段 | 备注 |
|---|---|---|
| 招收年级 | `enrollment_zones.level` | 1 或 6 |
| 序号 | `enrollment_zones.source_row` | 重新生成（初中表的 `=ROW()-1` 公式不可信） |
| 学校名称 | `schools.name` | (name, level) 唯一 |
| 对口地段 | `addresses.raw_text` + `normalized_text` | 规范化后 join |
| 对口地段所属街镇 | `addresses.township` | |
| 小区名称 | `enrollment_zones.community_name` | 两表保留各自的值 |
| 情况说明 | `enrollment_zones.notes` | 原文保留 |

---

## 4. ETL 数据处理 Pipeline

### 4.1 流程

```
S1 read excel  ─►  S2 normalize  ─►  S3 staging insert
                                          │
                                          ▼
                              S4 unique addresses 提取
                                          │
                                          ▼
                              S5 batch geocode (按 township)
                                          │
                                          ▼
                              S6 写正式表 addresses + enrollment_zones
                                          │
                                          ▼
                              S7 校验 v_master 行数 / 名称冲突清单
```

### 4.2 关键步骤说明

**S2 字符串规范化**（核心）：
```python
import unicodedata, re
def normalize_address(s: str) -> str:
    s = unicodedata.normalize("NFKC", s or "")        # 全→半角
    s = re.sub(r"[\s​-‏﻿]+", "", s)     # 去白与零宽
    s = s.replace("號", "号").replace("弄", "弄")      # 繁简兜底
    s = re.sub(r"[（(]", "(", s).replace("）", ")")
    return s
```
单元测试覆盖："中科路 2635 弄"、"中科路2635號"、全角空格、繁体字等变体。

**S5 地理编码批处理**：
```bash
# 一次只处理一个街镇，防超额
docker compose run --rm etl python -m etl geocode --township "上钢新村街道" --resume
# 列出所有 pending 地段
docker compose run --rm etl python -m etl geocode-status
```
- 内部按 50 条/秒（QPS 安全余量）
- tenacity 指数退避：1s → 2s → 4s → 抛 fail
- 每 50 条 commit 一次，断点写入 `geocode_at`
- 失败条目入 `geocode_failed`

### 4.3 触发方式（MVP）

CLI 命令（通过 `Makefile` 暴露）：
```makefile
import:        ## 解析 Excel → 入 staging
	docker compose run --rm etl python -m etl import

geocode:       ## 全量地理编码（按街镇分批）
	docker compose run --rm etl python -m etl geocode --resume

refresh:       ## 重新计算 master view 衍生数据
	docker compose run --rm etl python -m etl refresh

reset:         ## 危险：清空所有 ETL 表
	docker compose run --rm etl python -m etl reset --yes
```

不做 admin Web UI（feature.md 已明确不在范围）。

---

## 5. 高德 AMap API 用量估算与预算方案 ⭐

> 本节是设计文档的核心。以下额度依据 2025 年高德开放平台公开文档；实际以 [lbs.amap.com](https://lbs.amap.com) 控制台显示为准，下方策略已留 30%+ 余量。

### 5.1 免费额度（参考值）

| API | 个人开发者 | 企业开发者（免费） | QPS（个人/企业） |
|---|---|---|---|
| 地理 / 逆地理编码 | 5,000 / 日 | 30,000 / 日 | 30 / 100 |
| 输入提示 (Input Tips) | 5,000 / 日 | 30,000 / 日 | 30 / 100 |
| 周边搜索 / POI | 5,000 / 日 | 30,000 / 日 | 30 / 100 |
| JS API（地图加载） | 30 万 PV / 日 | 30 万 PV / 日 | — |

### 5.2 用量场景一：一次性地理编码（全量初始化）

| 项 | 估算 |
|---|---|
| 全局唯一地段总数 | ~7,000（取上界，去重前 ~14k） |
| 个人额度 | 5,000 / 日 |
| 完成天数 | **2 天**（按街镇分批，约 3,500 / 天） |
| QPS 控制 | 内部 sleep；最大 25 QPS |
| 失败重跑成本 | 0（已 cache，断点续传） |

→ **结论：免费即可完成全量入库。** 唯一开销是项目启动时的 2 个工作日跑批。

### 5.3 用量场景二：运行时 POI 调用

| 项 | 估算 |
|---|---|
| 每选中地段调用次数 | 1（type = 地铁站,公交站；半径 1km） |
| Redis 缓存 TTL | 7 天 |
| 缓存命中率假设 | 80%（地段集合稳定，热点效应明显） |
| MySQL 兜底 | 命中即返回，0 高德调用 |
| 1,000 DAU × 5 操作/人 | 5,000 操作/日 → ~1,000 真实 API 调用 |

→ **结论：1,000 DAU 完全在个人 5,000/日 内。** 即便完全 cache miss，也尚未触发额度。

### 5.4 用量场景三：搜索框联想

- 6,996 行数据全前端索引（fuse.js + 拼音首字母）→ **0 次 AMap API**
- 仅当用户输入 fuse.js 完全无匹配时回退到 AMap input tips（兜底，估算 < 100 次/日）

### 5.5 用量场景四：地图渲染

- AMap JS SDK 直连，按 PV 计；个人/企业均 30 万/日免费
- 1,000 DAU × 5 PV = 5,000 PV/日 → **远低于阈值**

### 5.6 预算分档与升级路径

| 阶段 | 用户量 | 配额方案 | 月成本 | 触发升级条件 |
|---|---|---|---|---|
| MVP | < 1,000 DAU | 个人 key 5k/日 + Redis 缓存 | **¥0** | — |
| 增长期 | 1k – 10k DAU | **企业认证（免费）**：营业执照走流程，配额提升至 30k/日 | **¥0** | API 单日触顶 ≥ 3 次 |
| 商业增量 | 10k – 50k DAU | 高德"商业增量"按调用计费 | 估 ¥3,000 – ¥15,000 / 月 | 企业额度也触顶 |
| 超大流量 | > 50k DAU | 高德商务议价、专线 | 议价 | — |

商业增量参考价（公开口径）：
- 地理编码 ≈ ¥0.005 – ¥0.01 / 次
- 周边搜索 ≈ ¥0.005 – ¥0.01 / 次
- 计算示例：100k POI 调用/日 × ¥0.005 × 30 = ¥15,000/月

> 对于本项目（个人 + 浦东垂直市场），**预计长期保持在免费档**。预算保留方案仅为风控用途。

### 5.7 申请高德 API Key 的具体步骤

1. **注册账号**：访问 https://lbs.amap.com → 用手机号注册 → 完成实名认证（个人）
2. **创建应用**：控制台 → 应用管理 → 我的应用 → 创建新应用 `school-district-pudong`
3. **添加两把 Key**（关键，**不要复用同一把 key**）：
   - **Key 1 — 前端 JS API**
     - 服务平台：`Web 端 (JS API)`
     - 安全密钥：勾选「白名单 + 域名校验」
     - 域名：先填 `localhost`、`127.0.0.1`，上线后追加 `your-domain.com`
   - **Key 2 — 后端 Web 服务**
     - 服务平台：`Web 服务`
     - 启用：地理编码 / 逆地理编码 / 周边搜索 / 输入提示
     - 安全密钥：**必须开启数字签名（sk）**，复制 sk 字符串
4. **企业认证**（建议提交，不强制）
   - 资料：营业执照 / 对公账户 → 1–3 个工作日审批
   - 通过后所有 API 配额自动提升至 30k/日
5. **后端代码加签**（防盗刷示例）：
   ```python
   import hashlib
   from urllib.parse import urlencode
   def sign(params: dict, sk: str) -> str:
       sorted_qs = urlencode(sorted(params.items()))
       return hashlib.md5((sorted_qs + sk).encode()).hexdigest()
   ```
6. **配置环境变量**（写入 `.env`，提交到 secrets manager 而非 git）：
   ```
   AMAP_KEY_WEB=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx        # 前端用，可以暴露
   AMAP_KEY_SERVER=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx     # 后端用
   AMAP_KEY_SERVER_SK=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx  # 严格保密
   ```
7. **监控用量**
   - 控制台 → 数据统计 每日查看
   - 后端暴露 `/metrics`（prometheus 格式）：`amap_request_total{api,status}`、`amap_cache_hit_ratio`
   - 阈值告警：日用量 > 配额 70% 自动通知（脚本 + 邮件）

---

## 6. 后端 API 设计 (FastAPI)

所有响应 JSON、UTF-8、gzip。OpenAPI schema 自动生成于 `/api/docs`。

| 路径 | 方法 | 描述 | 关联 feature |
|---|---|---|---|
| `/api/health` | GET | 健康检查 | — |
| `/api/master.geojson` | GET | 全量主表 GeoJSON（带 ETag、gzip） | F4、首屏 |
| `/api/townships` | GET | 街镇列表（去重） | F6 |
| `/api/search` | GET | `?q=&type=address|school|all`；返回前 20 候选 | F5 |
| `/api/addresses/{id}` | GET | 地段详情（对口小学+初中+情况说明） | F1、F11 |
| `/api/schools/{id}` | GET | 学校详情（对口数、街镇分布、九年一贯制） | F2、F7 |
| `/api/schools/{id}/zones.geojson` | GET | 该校所有对口地段 + α-shape 边界 | F2、F10 |
| `/api/poi/{address_id}` | GET | `?radius=1000&types=subway,bus`；后端代理高德，Redis 优先 | F3 |
| `/api/compare` | GET | `?ids=a,b,c`（最多 4 个）；并排对比数据 | F8 |
| `/api/share/encode` | POST | 状态对象 → 短串 | F12 |
| `/api/share/decode/{token}` | GET | 短串 → 状态对象 | F12 |

统一错误响应：
```json
{ "code": "ADDRESS_NOT_FOUND", "message": "地段不存在", "detail": { "id": 123 } }
```

中间件链：
1. RequestId（X-Request-Id 生成 / 透传）
2. GZipMiddleware（min_size=512）
3. ETag（基于 master_view 更新时间）
4. CORS（仅放行 `PUBLIC_DOMAIN`）

---

## 7. 前端结构 (React)

### 7.1 路由

单页 + Hash 路由（便于 URL 分享，且无需后端 fallback 配置）：
```
/                           初始视图
/#address/123               选中地段
/#school/456                选中学校
/#compare?ids=1,2,3         对比模式
/#share/{token}             分享落地（解析 token → setState）
```

### 7.2 组件树

```
<App>
├ <Header>           标题 + 切换学段 / 收藏入口
├ <SearchBox>        fuse.js 联想，支持拼音首字母
├ <Layout>
│  ├ <MapView>       核心：AMap 容器、点位渲染、α-shape 边界
│  ├ <SidePanel>     桌面右侧 / 移动端底部 sheet
│  │   ├ <DetailPanel>   F1/F7
│  │   ├ <FilterPanel>   F6
│  │   ├ <ComparePanel>  F8
│  │   └ <FavoritesPanel> F12
│  └ <PoiOverlay>    F3 周边 POI 列表 + 距离
└ <Footer>           数据来源 + 免责声明 (F13)
```

### 7.3 全局状态 (Zustand store)

```typescript
interface State {
  master: MasterRow[];          // 7k 行，IndexedDB 持久
  selectedAddressId: number | null;
  selectedSchoolId: number | null;
  filters: { townships: string[]; level: 1|6|null; nineYearOnly: boolean; withNotesOnly: boolean };
  compareIds: number[];
  favorites: { addresses: number[]; schools: number[] };
}
```

### 7.4 数据加载策略

```
启动 →
  ├ 先读 IndexedDB 缓存 (key=master_v{ETag})
  ├ 并行 fetch /api/master.geojson；命中 304 用缓存
  └ 回填 Zustand + 构建 fuse.js 索引
```
- 主表 ~6,996 行 → 1.5 MB JSON / 300 KB gzip
- IndexedDB TTL 24h 或 ETag 变化触发刷新

### 7.5 移动端适配 (F14)

- Tailwind 断点：`sm` 以下 SidePanel 改为底部抽屉（Bottom Sheet）
- 触摸优化：地图 pinch-zoom；地段标记点击区 ≥ 44pt
- 搜索框置顶悬浮，避免地图占满首屏

---

## 8. Docker 部署

### 8.1 docker-compose.yml 服务清单

```yaml
services:
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: school_district
      MYSQL_USER: app
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}
    command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci
    volumes:
      - mysql_data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      retries: 5

  redis:
    image: redis:7-alpine
    command: redis-server --maxmemory 200mb --maxmemory-policy allkeys-lru
    volumes:
      - redis_data:/data

  backend:
    build: ./backend
    environment:
      DATABASE_URL: mysql+aiomysql://app:${MYSQL_PASSWORD}@mysql/school_district
      REDIS_URL: redis://redis:6379/0
      AMAP_KEY_SERVER: ${AMAP_KEY_SERVER}
      AMAP_KEY_SERVER_SK: ${AMAP_KEY_SERVER_SK}
    depends_on:
      mysql:
        condition: service_healthy
      redis:
        condition: service_started
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]

  frontend:
    build: ./frontend       # 多阶段：node build → nginx serve
    environment:
      VITE_AMAP_KEY_WEB: ${AMAP_KEY_WEB}

  caddy:
    image: caddy:2-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
    depends_on: [frontend, backend]

  etl:
    build: ./backend         # 与 backend 同镜像
    profiles: ["tools"]      # 默认不启动；docker compose run --rm etl ...
    environment:
      DATABASE_URL: mysql+aiomysql://app:${MYSQL_PASSWORD}@mysql/school_district
      AMAP_KEY_SERVER: ${AMAP_KEY_SERVER}
      AMAP_KEY_SERVER_SK: ${AMAP_KEY_SERVER_SK}
    depends_on:
      mysql:
        condition: service_healthy

volumes:
  mysql_data:
  redis_data:
  caddy_data:
```

### 8.2 Caddyfile

```
{$PUBLIC_DOMAIN} {
  encode gzip zstd

  handle_path /api/* {
    reverse_proxy backend:8000
  }

  handle {
    reverse_proxy frontend:80
  }
}
```
Caddy 自动签发 / 续期 Let's Encrypt 证书。

### 8.3 .env.example

```
PUBLIC_DOMAIN=school-pd.example.com
MYSQL_ROOT_PASSWORD=change-me
MYSQL_PASSWORD=change-me
AMAP_KEY_WEB=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
AMAP_KEY_SERVER=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
AMAP_KEY_SERVER_SK=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### 8.4 资源预算（单机 VPS）

| 资源 | 推荐配置 |
|---|---|
| CPU | 2 vCPU |
| RAM | 4 GB（mysql 1G / redis 256M / backend 512M / frontend+caddy 200M / 余量 2G） |
| 磁盘 | 40 GB SSD（mysql_data ~500 MB；caddy data + 日志） |
| 带宽 | 3 Mbps（首屏 ~300 KB；POI 调用极少） |

| 供应商示例 | 月费 |
|---|---|
| 阿里云 ECS t6 (2C4G) | ¥80 – 150 |
| 腾讯云轻量应用 | ¥80 – 150 |
| Vultr / DigitalOcean / Hetzner | $5 – 12 |

### 8.5 备份

宿主机 cron：
```bash
0 3 * * * docker exec mysql mysqldump -uroot -p${PWD} school_district | gzip > /backup/sd_$(date +\%F).sql.gz
0 4 * * 0 find /backup -name 'sd_*.sql.gz' -mtime +30 -delete
```

---

## 9. 性能与缓存

| 资源 | 缓存策略 |
|---|---|
| `/api/master.geojson` | ETag + gzip；浏览器 24h；IndexedDB 持久化 |
| `/api/poi/{id}` | Redis 7d；MySQL `poi_cache` 30d 兜底 |
| `/api/schools/{id}/zones.geojson` | Redis 30d（因边界算法稳定） |
| 地图瓦片 | AMap CDN 自管 |
| API 响应 | FastAPI GZip middleware；`Cache-Control: max-age=300` |

## 10. 开发里程碑

| Milestone | 范围 | 估时（业余时间） |
|---|---|---|
| M1 | docker-compose 起 mysql+redis；FastAPI hello world | 1 周 |
| M2 | ETL：Excel 解析 + 规范化 + 入库；Alembic 迁移 | 1 周 |
| M3 | ETL：地理编码批处理；7k 地段全量入库 | 1 周（API 跑批 2 天） |
| M4 | 后端 API：F1/F2/F4 + master.geojson | 1 周 |
| M5 | 前端：地图 + 搜索 + 详情面板（F1/F2/F5/F11） | 2 周 |
| M6 | F3 POI、F6 筛选、F8 对比、F9 冲突提示 | 1 周 |
| M7 | F10 边界、F12 分享/收藏、F13 免责、F14 移动端 | 1 周 |
| M8 | Caddy + HTTPS + 域名 + 上线 + 监控 | 0.5 周 |

总计 ≈ **8.5 周** 业余时间。

## 11. 风险与规避

| 风险 | 规避策略 |
|---|---|
| AMap 配额触顶 | Redis 缓存 + 静态化 GeoJSON + 企业认证升级 + 商业包预算（见 §5.6） |
| 地段字符串规范化漏匹配 | 单元测试覆盖 30+ 变体；`geocode_failed` 表人工 review；fallback 用 `LIKE %xxx%` 兜底 |
| α-shape 在散点稀疏区域不合理 | 地段 < 5 的学校只画点不画面；UI 强提示"参考边界" |
| Web 服务 key 被盗刷 | 强制开启 sk 数字签名；前端 key 绑定域名；后端记录每次调用便于审计 |
| 2027 年新版数据 schema 变化 | ETL 入口加 schema 断言；Alembic 管理迁移；保留历年 raw Excel |
| 单机 VPS 故障 | 每日 mysqldump 到对象存储；docker-compose 一键拉起 ≤ 5 分钟 |

## 12. 附录

### 12.1 高德开发者后台路径速查

| 操作 | 路径 |
|---|---|
| 创建应用 | 控制台 → 应用管理 → 我的应用 → 创建新应用 |
| 添加 key | 应用详情页 → 添加 Key |
| 启用服务 | Key 详情 → 服务平台勾选 → 服务列表勾选 |
| 启用签名 | Key 详情 → 安全密钥 → 启用数字签名 |
| 用量查询 | 控制台 → 数据统计 |
| 企业认证 | 控制台 → 账号信息 → 实名认证 → 企业 |

### 12.2 开放问题（留待实施时确认）

- 地段对应"学校自身坐标"是否需要单独地理编码？（用于地图直接展示学校位置；可在 ETL S5 后追加一次"按学校名地理编码"任务）
- α-shape 的 α 值如何选？建议先用 `α = 中位数最近邻距离 × 2` 经验公式
- 数据分享是否要用短链服务？MVP 直接 base64 + 压缩；超过 2KB 再走后端短链表
