# Module 4 — 运维监控（Prometheus + 配额告警）进度留痕

> 完成时间：2026-05-04
> 范围：Module 3 文档里 Module 4 候选 (b)：`/metrics` + AMap 配额告警。
> (a) F4 下载入口、(c) 部署上线 + 全量地理编码均不在本轮。

---

## 1. 已交付清单

### 后端

| 文件 | 作用 |
|---|---|
| `backend/pyproject.toml` | 加 `prometheus-client>=0.20` |
| `backend/app/config.py` | 加 `amap_monthly_quota`（默认 150000）+ `amap_quota_alert_threshold`（默认 0.7） |
| `backend/app/metrics.py` | **新文件**：Prometheus collectors 集中定义（6 个） |
| `backend/app/middleware.py` | **新文件**：`PrometheusMiddleware` 记录 HTTP 请求计数 + 时延（用 route template 控制 cardinality） |
| `backend/app/services/amap.py` | 把 `geocode` / `search_around` 拆 outer/inner，外层埋 `amap_requests_total` + `amap_request_duration_seconds`，避免 tenacity retry 多倍计数 |
| `backend/app/routers/poi.py` | redis / mysql / amap 三层 hit 分别打 `poi_cache_hits_total` |
| `backend/app/routers/metrics.py` | **新文件**：`GET /metrics`（裸 root 路径，符合 Prometheus 约定） |
| `backend/app/main.py` | 挂 `PrometheusMiddleware` + 注册 `metrics` router |
| `backend/etl/geocoder.py` | 每条 ok / failed 都打 `geocode_addresses_total` |
| `backend/etl/quota.py` | **新文件**：`quota_check(daily, threshold)` 直接读 `addresses` 表（不依赖 Prometheus 计数器，DB 是真相源） |
| `backend/etl/__main__.py` | 加 `python -m etl quota-check` 子命令；越阈值退出码 1（cron 触发邮件友好） |
| `Makefile` | 加 `make quota-check` 快捷 |

### Collectors 全景

| 名称 | 类型 | Labels | 来源 |
|---|---|---|---|
| `amap_requests_total` | Counter | `api ∈ {geocode, search_around}`, `status ∈ {ok, error}` | `app/services/amap.py` |
| `amap_request_duration_seconds` | Histogram | `api` | 同上；包含 retry 总耗时 |
| `poi_cache_hits_total` | Counter | `layer ∈ {redis, mysql, amap}` | `app/routers/poi.py` |
| `geocode_addresses_total` | Counter | `status ∈ {ok, failed}` | `etl/geocoder.py` |
| `http_requests_total` | Counter | `method`, `path`（route 模板）, `status_class ∈ {2xx,3xx,4xx,5xx}` | `app/middleware.py` |
| `http_request_duration_seconds` | Histogram | `method`, `path` | 同上 |

外加 `prometheus_client` 默认带的 `process_*` / `python_gc_*` 系列。

---

## 2. 设计决策

1. **`amap_requests_total` 在 outer 层计数**：原 `geocode` / `search_around` 用 `@retry` 装饰，若直接埋点会被 tenacity 反复触发计数。改成 `geocode → _observed("geocode", _geocode_impl(...))`，外层负责一次性计数 + 时延，内层保留 retry。这样 `amap_requests_total` 反映的是"用户视角的请求"，与高德控制台的"调用次数"统计可对账。
2. **`http_requests_total.path` 用路由模板而非 raw path**。`/api/addresses/123` / `/api/addresses/456` 都归到同一个 label `path="/api/addresses/{address_id}"`，否则 7k 地段就是 7k 个 series，Prometheus 直接喘不过气。未匹配的请求归到 `<unmatched>`。
3. **不在中间件里时序 `/metrics` 自身**：scrape 频率高，不希望 scrape 自己污染时延 histogram；中间件首行就 short-circuit。
4. **`PrometheusMiddleware` 加在最外层**（最后 `add_middleware`）。Starlette 的栈顺序是"后加者外包"，所以现在的链是 `Prometheus → CORS → GZip → app`。因此 `http_request_duration_seconds` 包含了 gzip 序列化时间，这是用户实际感知的时延。
5. **`quota-check` 读 DB 不读 metric**。Prometheus 计数器进程重启就归零；地址表里的 `geocode_at = CURDATE()` 才是当日用量的真相源。这样即使 backend 容器频繁重启（升级、重 build），配额统计不丢。
6. **退出码 1 = 越过阈值**。cron 友好：`make quota-check || mail ...`。配置错误（quota ≤ 0）退出 2，与"越阈值"区分。
7. **不内置邮件 / Webhook 发送**。每个用户的告警通道不同（Slack / 邮件 / 飞书），脚本只暴露退出码 + JSON 输出，用户接 cron 自由组合。`docs/module-4-progress.md` §6 给了 cron 示例。
8. **不引入 push gateway**。本项目是单机 VPS + ETL 容器一次性跑批。ETL 退出后 Prometheus 拉不到那一段 counter，但 `addresses.geocode_at` 记录还在，重要数据已落 DB。如果未来上 K8s + 多 worker，再考虑 push gateway。

---

## 3. 验证记录

| 检查 | 结果 |
|---|---|
| `python -c 'ast.parse(...)'` 10 个新/改后端文件 | 全部 ok |
| `import app.metrics` + `inc()` + `generate_latest()` | 输出符合 Prometheus 文本格式（含 labels）；样例：<br>`amap_requests_total{api="geocode",status="ok"} 1.0` |
| 端到端 scrape 测试（容器） | 留给用户：`curl localhost:8000/metrics | head` |
| 高 cardinality 风险 | route 模板已限制 path label；status_class 只 5 桶 |

未做：
- 真容器内 `make migrate && curl /metrics` 烟测（需用户操作 Docker）
- AMap key 真实下的 `amap_requests_total` 累加观察

---

## 4. 用户操作

```bash
# 1. 更新依赖（重 build backend 镜像）
docker compose build backend
docker compose up -d backend

# 2. 看 metrics
curl -s localhost:8000/metrics | grep -E '^(amap_|poi_|geocode_|http_)' | head -40
# 至少应能看到 process_* / python_gc_* 系列；
# amap_* / poi_* / geocode_* 在第一次相关请求后才出现 series。

# 3. 配额检查（任何时候都可跑）
make quota-check
# 输出 JSON；越阈值退出 1：
#   "used_today": 4321,
#   "ratio": 0.8642,
#   "alert": true

# 4. 接 cron（示例：每 15 min 检查一次）
crontab -e
# */15 * * * * cd /path/to/project && (make quota-check >/dev/null 2>&1 || \
#   echo "AMap usage > 70%" | mail -s 'amap quota alert' you@example.com)
```

### Prometheus 抓取配置（如已部署 Prometheus）

```yaml
# prometheus.yml
scrape_configs:
  - job_name: school-district-backend
    metrics_path: /metrics
    static_configs:
      - targets: ['backend:8000']  # 同一 docker network；外部抓改成 :8000 映射
    scrape_interval: 30s
```

### 关键告警表达式（参考）

| 告警 | PromQL |
|---|---|
| AMap 错误率 > 5% | `sum(rate(amap_requests_total{status="error"}[5m])) / sum(rate(amap_requests_total[5m])) > 0.05` |
| POI 缓存命中率 < 60% | `sum(rate(poi_cache_hits_total{layer=~"redis|mysql"}[10m])) / sum(rate(poi_cache_hits_total[10m])) < 0.6` |
| 5xx 占比突增 | `sum(rate(http_requests_total{status_class="5xx"}[5m])) / sum(rate(http_requests_total[5m])) > 0.01` |
| 地理编码当日剩余 < 200 | `5000 - sum(increase(geocode_addresses_total{status="ok"}[1d])) < 200` ⚠️ 进程重启会重置；优先用 `make quota-check` |

---

## 5. 已知 TODO（不阻塞，下一模块解决）

| 编号 | 描述 | 跟进 |
|---|---|---|
| T12 | `geocode_addresses_total` 进程重启归零（典型 Prometheus 计数器特性） | quota-check 走 DB 已规避；如未来要 PromQL 统计当日总量，加 push gateway 或换 SQL exporter |
| T13 | 没集成 Grafana dashboard JSON | 暂不需要；用户跑起 Prometheus 后可手画 |
| T14 | `/metrics` 没鉴权 | 单机内网可忽略；公网部署时建议在 Caddy 层加 IP allowlist |
| T15 | search.py / share.py / compare.py 等暂未单独埋点 | HTTP middleware 已捕捉到；如未来要细分缓存/查询路径再加 |

---

## 6. Module 5 起点建议

按用户先前指派的优先级，剩余两块：

1. **F4 下载入口** — 后端导出 `master.csv` + 前端 download 按钮（纯代码，半天）
2. **部署上线** — Caddy + Let's Encrypt + 域名 + 全量地理编码（需 VPS + 真 key + 2 天跑批）

可继续按"功能 → 部署"切，也可合并；user 决定。
