# 浦东学区房地图 (School District Map)

基于上海市浦东新区 2026 年招生地段公示数据的地图 Web 应用。
设计文档：[`feature.md`](./feature.md) · [`design.md`](./design.md)

## 快速开始（仅后端 / Module 1）

```bash
cp .env.example .env       # 填入 MYSQL/AMAP 等密钥
make build                 # 构建 backend 镜像
make up                    # 起 mysql + redis + backend
make migrate               # 应用 Alembic 初始 schema
make import                # 解析 Excel → MySQL（约 1 分钟）

# 设置 AMAP_KEY_SERVER 后再跑：
make geocode               # 全量地理编码（按街镇分批，可断点续传）
make geocode TOWNSHIP="上钢新村街道"   # 只跑一个街镇

curl http://localhost:8000/api/health
curl http://localhost:8000/api/townships
open http://localhost:8000/api/docs
```

## 模块进度
- [x] M1 后端基础设施（mysql + redis + FastAPI + Alembic + ETL import）
- [ ] M3 地理编码（代码已就绪，等 AMAP_KEY_SERVER）
- [ ] M5 前端（React + AMap JS API）
- [ ] M8 上线（Caddy + HTTPS）

更多见 [`docs/`](./docs/)。
