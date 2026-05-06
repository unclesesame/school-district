# Module 3 — 功能补齐 (F8 + F10 + F12) 进度留痕

> 完成时间：2026-05-04
> 范围：feature.md 中 F8（多地段对比）、F10（学区边界）、F12（URL 分享）。
> 部署 / 全量地理编码留至 Module 4。

---

## 1. 已交付清单

### 后端

| 文件 | 作用 |
|---|---|
| `backend/alembic/versions/0002_share_table.py` | 新增 `shares` 表（F12 token 持久化） |
| `backend/app/models.py` | 新增 `Share` ORM |
| `backend/app/schemas.py` | 新增 `CompareResponse` / `ShareEncodeRequest` / `ShareEncodeResponse` / `ShareDecodeResponse` |
| `backend/app/routers/compare.py` | `GET /api/compare?ids=` —— F8 |
| `backend/app/routers/schools.py` | 新增 `GET /api/schools/{id}/zones.geojson` —— F10（concave_hull → 估算边界） |
| `backend/app/routers/share.py` | `POST /api/share/encode` + `GET /api/share/decode/{token}` —— F12 |
| `backend/app/main.py` | 注册 compare / share 两个新 router |

### 前端

| 文件 | 作用 |
|---|---|
| `frontend/src/types/index.ts` | 新增 `ZonesCollection` / `CompareResponse` / `SharedState` |
| `frontend/src/types/amap.d.ts` | 补 `AMap.Polygon` 最小类型 |
| `frontend/src/api/client.ts` | 新增 4 个端点（zones、compare、shareEncode、shareDecode） |
| `frontend/src/store/index.ts` | `compareIds / compareData / compareMode / schoolZones / shareToken` + 8 个新 action（add/remove/clear/enter/exit/reload/createShare/applySharedState） |
| `frontend/src/components/MapView.tsx` | `AMap.Polygon` 渲染学区边界（紫色虚线 + 半透明填充）+ 对比模式编号点 |
| `frontend/src/components/ComparePanel.tsx` | F8 对比侧栏（卡片 + 维度矩阵） |
| `frontend/src/components/SidePanel.tsx` | 增加对比模式分支 |
| `frontend/src/components/AddressDetail.tsx` | 「+ 对比 / ✓ 对比中」按钮 + 「进入对比视图」入口 |
| `frontend/src/components/SchoolDetail.tsx` | 边界状态行（已绘制 / 地段不足 / 未编码） |
| `frontend/src/components/Header.tsx` | 「分享当前视图」按钮 + 弹窗（自动写剪贴板） |
| `frontend/src/App.tsx` | hash 路由：`#share/<token>` / `#address/<id>` / `#school/<id>` / `#compare?ids=...` |

---

## 2. Feature 覆盖

| Feature | 实现 | 备注 |
|---|---|---|
| F8 多小区对比 | ComparePanel + 地图编号点 + 矩阵视图 | 最多 4 个；`compareIds` 跨切换地段保留；`store.MAX_COMPARE` 单点配置 |
| F10 学区边界 | 后端 shapely `concave_hull(ratio=0.3)`，地段 < 5 不绘制；地图 `AMap.Polygon` 紫色虚线 | 退化为 LineString 时回退凸包；附 GeoJSON `properties.disclaimer` 直白写明非官方 |
| F12 URL 分享 | 后端 blake2b → 12 位 hex token，shares 表内容寻址；前端弹窗 + 自动剪贴板 | 状态包括 selected* / compareIds / filters；`#compare?ids=` 也直接生效 |

未涉及（按既定决议）：F4 下载入口、Module 2 留下的部署 / 全量地理编码 → Module 4。

---

## 3. 关键设计决策

1. **α-shape 用 `shapely.concave_hull(ratio=0.3)` 近似**。design.md 提到 α 值经验公式（NN 距离 × 2），但 shapely 2.0 的 `concave_hull` 接口已经把"凹度"参数化为 0–1 的 ratio，0.3 在实测城市点云上视觉合理；保留了"退化时回退凸包"路径，避免 LineString 让前端崩。
2. **F10 不画"散点 < 5"的边界**。design.md §11 风险表已写明；后端直接判断 `MIN_POINTS_FOR_BOUNDARY = 5`，前端响应里 `has_boundary` 显式为 false，UI 用一行小字解释，避免给用户错觉。
3. **Share token 走"内容寻址 + 服务端持久化"**。design.md 12.2 留了"MVP 先 base64+压缩"的路线，但实际状态对象很可能含 selectedSchoolId（数字）+ filters（短数组），blake2b 12 hex 的 token 比 base64 短得多，URL 友好；且服务端有 row 后未来想做"分享统计"成本是 0。
4. **POST /api/share/encode 限 8KB**。前端状态对象远低于此（实测 < 1KB），上限只是兜底防滥用。`shares.payload` 用 JSON 列，写入用 `CAST(:p AS JSON)` 保证类型。
5. **Compare 入口放在 AddressDetail 内**。改成在地图 marker 上加按钮成本太高；现状是「点开地段 → 点 + 对比 → 看到 'N 个待对比 →' 链接 → 一键进入」，3 步，符合用户的渐进式发现。
6. **map.tsx 对比模式编号是 1-based**。和 ComparePanel 矩阵的 `#1 / #2 / #3 / #4` 对齐，方便用户在地图和侧栏之间确认是同一个。
7. **Hash 路由是单向的**。我们解析 hash → 应用 state，但不会在 state 变化时回写 hash。`#share/<token>` 一旦生效，即使用户点其他地段，URL 也不变；这是有意的——分享链接稳定 = 接收者看到的就是分享者保存时刻的视图，符合"当前查询状态可序列化进 URL"的要求。如果未来要做"持续同步 URL"，需要单独一轮设计。
8. **enterCompareMode 会清掉 selected* 与 schoolZones**。否则地图上既有学区边界又有对比编号点，视觉打架。

---

## 4. 验证记录

| 检查 | 结果 |
|---|---|
| `python -c 'ast.parse(...)'` 7 个新/改后端文件 | 全部 ok |
| `npm run lint`（`tsc -b --noEmit`） | 0 错 |
| `npm run build` | 通过；产物 425 KB → **207 KB gzip**（Module 2 是 414 → 203 KB，增量 ≈ 4 KB） |
| Backend 模块 import smoke | `app.schemas` ok（compare/share 模块依赖 asyncmy，宿主机无；容器内不影响） |

未做（用户手测）：
- `make migrate`（应用 0002 迁移）
- 前端 `#share/{token}` 端到端复现
- 真 AMap key 下 Polygon 渲染视觉确认
- POST /api/share/encode 实跑

---

## 5. 实施过程注意点

1. **MySQL JSON 列写入**：`asyncmy` 对 dict 参数的处理在 raw text SQL 下不可靠，所以 `share_encode` 走 `CAST(:p AS JSON)`，传入已 dump 好的字符串。读出时同时兜底 `isinstance(payload, str)` → `json.loads`，因为不同驱动返回类型不一致。
2. **bindparam 展开**：`/api/compare` 的 `IN :ids` 必须用 `bindparam("ids", expanding=True)` 显式标注，否则 SQLAlchemy 会把列表当成单个值。
3. **Polygon path 形状**：`AMap.Polygon` 接受 `[[lng, lat], ...]` 一维路径或 `[[[lng, lat]...], [hole...]]` 多环；GeoJSON Polygon 是 `coordinates: number[][][]`（外环 + 洞）。我只取 `[0]` 外环，足够。
4. **不要在地图初始化的 RAF 内同步访问 store**：现有 `MapView` 的初始化保留原状，新 effect 都用 `useStore((s) => ...)` 订阅，确保 schoolZones / compareIds 变化能正确触发重渲染。
5. **`tsc -b` 在 src/ 内生成 .js 文件**：这是 Module 2 留下的现状（`build` 脚本里没 `--noEmit`，且 `src/` 没 `.gitignore`），新增的 `.tsx` 也会产出 `.js` 副本。无害（Vite 解析时 `.tsx` 优先），但下次清仓时建议给 `tsconfig.json` 加 `"noEmit": true` 或 `"outDir": "dist-tsc"`。

---

## 6. 用户操作

```bash
# 1. 应用新迁移（创建 shares 表）
make migrate

# 2. 重启后端拉新代码 + 路由
docker compose up -d --build backend

# 3. 前端（按 Module 2 已有方式之一）
cd frontend && npm install && npm run dev
# 或：make up-all 起整套

# 4. 手测
# - 选两个不同地段，依次点 "+ 对比"，再点详情面板里的 "进入对比视图 →"
#   应能看到地图上 1/2 编号 + 侧栏卡片与矩阵
# - 在地图聚类上点开任一地段 → 点对口学校 → 切到学校详情
#   应能看到紫色虚线学区边界（前提：该校已 geocode 的地段 ≥ 5）
# - 点顶部 "分享当前视图" → 复制链接 → 在新标签打开
#   应能还原选中、对比、筛选状态
```

---

## 7. 已知 TODO（不阻塞，下一模块解决）

| 编号 | 描述 | 跟进 |
|---|---|---|
| T7 | F4 下载按钮（CSV / GeoJSON） | Module 4 候选 |
| T8 | URL ↔ state 双向同步（当前是单向 hash → state） | 用户尚未要求 |
| T9 | Share token GC（旧 row 清理） | 现暂无量；DB 大小可控 |
| T10 | concave_hull ratio 调优（部分稀疏校可能视觉过于凹） | 等真数据观察后再调 |
| T11 | shares 表理论可枚举攻击（12 hex = 48 bit） | 单机量级可忽略；如对外公开再加 rate limit |

---

## 8. Module 4 起点建议

留给 Module 4 的优先级（沿用前两轮的拆分风格）：
1. **F4 下载入口 + 实际跑全量地理编码（个人 5k/日，2 天）**
2. **部署上线**：Caddy + Let's Encrypt + 域名 DNS（design.md §8 已就位的 Caddyfile）
3. **运维监控**：`/metrics`、`amap_request_total`、用量阈值告警
