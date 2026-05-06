# Module 2 — Frontend (React + AMap) 进度留痕

> 完成时间：2026-05-03
> 范围：design.md §7 全部 + §8 frontend 容器化

---

## 1. 已交付清单

```
frontend/
├── package.json            React 18 + Vite 5 + TS 5 + Zustand 4 + Tailwind 3 + fuse.js + pinyin-pro
├── tsconfig.json
├── vite.config.ts          dev 时 /api → http://localhost:8000 反代
├── tailwind.config.js      + postcss.config.js
├── index.html              中文 meta；移动端 user-scalable=no
├── nginx.conf              生产容器静态托管（SPA fallback + gzip）
├── Dockerfile              多阶段：node:20 build → nginx:alpine
├── .dockerignore
├── .env.example            VITE_AMAP_KEY_WEB / VITE_AMAP_SECURITY_CODE
└── src/
    ├── main.tsx
    ├── App.tsx                顶级布局：Header / SearchBox / MapView / SidePanel / Footer
    ├── api/client.ts          薄 fetch 封装；与后端 API 一一对应
    ├── lib/amap.ts            AMap JS API 2.0 loader（含 securityJsCode）
    ├── lib/cache.ts           IndexedDB 持久化 master.geojson（24h TTL + 后台刷新）
    ├── lib/search.ts          fuse.js + pinyin-pro 索引；学校/小区/地段三类合一
    ├── store/index.ts         Zustand store（数据 / 选择 / 筛选 / 收藏 / POI）
    ├── styles/index.css       Tailwind + AMap container 样式
    ├── types/index.ts         类型声明（Master / AddressDetail / SchoolDetail / POI / Filters）
    ├── types/amap.d.ts        AMap 2.0 最小 ambient 类型（@types/amap-js-api 不存在）
    └── components/
        ├── Header.tsx
        ├── SearchBox.tsx       下拉建议；学校/初中/小学色码；拼音首字母
        ├── MapView.tsx         AMap 容器；MarkerCluster；选中高亮；自动 fitBounds
        ├── SidePanel.tsx       桌面右侧 96px / 移动端底部抽屉
        ├── AddressDetail.tsx   F1：对口小学+初中+情况说明+冲突⚠️+POI（自动加载）
        ├── SchoolDetail.tsx    F2/F7：街镇分布柱状 + 9-year 标注 + notes 样例
        ├── PoiList.tsx         F3：地铁 + 公交 + 距离
        ├── FilterPanel.tsx     F6：街镇 + 学段 + 9-year + 含说明
        └── Footer.tsx          F13：数据来源 + 免责声明
```

`docker-compose.yml` 中新增 `frontend` 服务（多阶段构建 → nginx 静态托管，监听 5173 → 80）。

---

## 2. 功能映射 (feature.md → 实现)

| Feature | 实现位置 |
|---|---|
| F1 地段→对口小学+初中 | `AddressDetail.tsx` + `SchoolBlock` 子组件 |
| F2 学校→所有对口小区 | `SchoolDetail.tsx`；`MapView` 自动 fitBounds 到所有匹配点 |
| F3 周边 POI | `AddressDetail` 选中后自动 `loadPoi(1000)` → `PoiList` |
| F5 模糊搜索 + 拼音 | `SearchBox` + `lib/search.ts`（fuse.js + pinyin-pro）|
| F6 多条件筛选 | `FilterPanel`（街镇 / 学段 / 9-year / 含说明） |
| F7 学校详情 | `SchoolDetail`（地段总数、街镇分布、9-year、notes 样例） |
| F9 数据冲突提示 | `AddressDetail` 顶部 ⚠️ banner；地图点位描黄 |
| F11 情况说明原文 | `AddressDetail` `notes` 字段 `whitespace-pre-wrap` 全文展示 |
| F12 收藏 | `store.favorites`，localStorage 持久；`FilterPanel` 列出 |
| F13 数据来源 / 免责 | `Footer.tsx` |
| F14 移动端 | Tailwind `sm:` 断点；右下角浮动按钮 + 底部抽屉 |

未实现（标注为下一模块）：
- F4 主表 CSV/GeoJSON 下载入口（数据已通过 `/api/master.geojson` 流向前端，UI 入口待加）
- F8 多小区对比 panel
- F10 学区 α-shape 边界
- F12 URL 状态分享（收藏已可用）

---

## 3. 验证记录

| 检查 | 结果 |
|---|---|
| `npm install` | 139 包，0 警告 |
| `npm run build` | 通过；`tsc -b` 0 错；产物 414 KB → **203 KB gzip** ✓ < 300KB 目标 |
| `npm run dev` 启动 | Vite 5.4.21 ready in 308 ms |
| Vite 反代 `/api/health` | `{status:ok, db:true, redis:true}` ✓ |
| Vite 反代 `/api/master.geojson` | 5 features（5 个已 geocode 的地段）✓ |
| `package.json` 依赖均装 | 用本地 npm 11 验证 |

---

## 4. 实施过程修复的问题

1. **MySQL 8 + SRID 4326 lat-first 陷阱**
   高德返回 `(lng, lat)`，但 MySQL 8 SRID 4326 (WGS84) 按 OGC 规范 lat-first。原代码用 `POINT(:lng, :lat)` 与 `ST_X→lng` 导致经纬度互换。
   修复：写入 `POINT(:lat, :lng)`，读取 `ST_X(...) AS lat, ST_Y(...) AS lng`，并在 `addresses.py` / `poi.py` / `0001_initial_schema.py` 三处统一注释。
   CLAUDE.md 新增此约定。

2. **`/api/addresses/{id}` 依赖 v_master**
   原实现只查 `v_master`，但 `v_master` 过滤 `geocode_status='ok'`，导致未地理编码的地段返回 404。
   修复：改为直接 `JOIN enrollment_zones + schools` 推导，未 geocode 也能看小学/初中/情况说明，仅 `lat/lng=null`。

3. **MySQL 8 SPATIAL INDEX 要求 NOT NULL**
   MVP 不做 DB 端空间范围查询（POI 走高德），SPATIAL INDEX 不在关键路径，已从 migration 0001 中移除并加注释。

4. **Alembic DDL 半事务行为**
   MySQL DDL 不可回滚；首次失败留下了孤儿 `schools` 表。流程已加备忘：失败后用 `DROP DATABASE / CREATE DATABASE` 而非局部清理。

5. **`@types/amap-js-api` 不存在于 npm 仓库**
   改为自写 `frontend/src/types/amap.d.ts` 最小 ambient 类型。

6. **Docker layer cache 假阴性**
   `docker compose build` 在源码改动后偶尔仍走 cache。结论：每当改 `app/` 或 `etl/`，要么用 `--no-cache`，要么改动 Dockerfile 的某行触发重建。Makefile 的 `build` 命令保持原样（dev 时大概率有效），疑难时手动 `--no-cache`。

---

## 5. 用户验证步骤（推荐手测）

```bash
# 后端已起，前端任选一种：

# 方案 A - 本地 dev（推荐手测，HMR）
cd frontend
cp .env.example .env.local
# 编辑 .env.local，填入 VITE_AMAP_KEY_WEB （= 高德 Web JS API key）
npm install        # 一次
npm run dev        # 打开 http://localhost:5173

# 方案 B - 容器化整套
make up-all        # 含 frontend，整套起
open http://localhost:5173
```

预期看到：
- 浦东中心点位的地图（缩放级别 11）
- 5 个绿色小圆点（已 geocode 的地段）+ 周围聚类圆
- 顶部搜索框输入「昌里」会出 2 学校 + 3 地段建议
- 点击地图上点 → 右侧（桌面）/ 底部（移动）出详情面板
- 详情面板含：对口小学、对口初中、附近地铁/公交（最多 1km，按 1km 半径取前 6）

---

## 6. 下一模块建议

**Module 3：补齐运维 + 增强功能**
- F8 多小区对比 panel（store 已留 `compareIds` 字段）
- F10 学区 α-shape 边界（后端 `/api/schools/{id}/zones.geojson` 待写；前端 AMap.Polygon）
- F12 URL 状态分享
- 部署：Caddy 反代 + Let's Encrypt（design.md §8 已经有 Caddyfile）
- 跑全量地理编码（个人 5k/日，约 8926 / 5000 ≈ 2 天）
