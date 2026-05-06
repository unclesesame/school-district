import { useStore } from "../store";

export function SchoolDetailView() {
  const detail = useStore((s) => s.schoolDetail);
  const zones = useStore((s) => s.schoolZones);
  const favs = useStore((s) => s.favorites);
  const toggleFav = useStore((s) => s.toggleFavoriteSchool);

  if (!detail) return <div className="text-sm text-slate-500">加载中…</div>;
  const isFav = favs.schools.includes(detail.id);
  const sorted = Object.entries(detail.townships).sort((a, b) => b[1] - a[1]);
  const geocoded = zones?.address_count ?? 0;
  const hasBoundary = zones?.has_boundary ?? false;

  return (
    <div className="space-y-3 text-sm">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">{detail.name}</h3>
          <button
            className={
              "text-xs px-2 py-0.5 rounded border " +
              (isFav ? "bg-amber-100 border-amber-300 text-amber-800" : "border-slate-300 text-slate-600")
            }
            onClick={() => toggleFav(detail.id)}
          >
            {isFav ? "★ 已收藏" : "☆ 收藏"}
          </button>
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          <span className={detail.level === 1 ? "text-amber-700" : "text-violet-700"}>
            {detail.level === 1 ? "小学" : "初中"}
          </span>
          {detail.township && <> · {detail.township}</>}
          {detail.is_nine_year && (
            <span className="ml-2 inline-block text-[10px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded">
              九年一贯制
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <Stat label="对口地段总数" value={detail.address_count} />
        <Stat label="覆盖街镇" value={Object.keys(detail.townships).length} />
      </div>

      <div className="text-[11px] text-slate-500 leading-relaxed border border-violet-100 bg-violet-50/40 rounded px-2 py-1.5">
        {hasBoundary ? (
          <>
            地图上紫色虚线区域为基于 {geocoded} 个已编码地段自动估算的<strong>近似学区边界</strong>，
            <span className="text-rose-600">非官方边界，仅供参考</span>。以学校最终通知为准。
          </>
        ) : geocoded > 0 ? (
          <>
            该校共有 {geocoded} 个已编码地段；少于 5 个时不绘制估算边界。
          </>
        ) : (
          <>该校所有对口地段尚未地理编码，地图无法显示点位（运行 <code>make geocode</code>）。</>
        )}
      </div>

      <div>
        <div className="text-xs font-semibold text-slate-500 mb-1">街镇分布</div>
        <ul className="space-y-1 text-xs">
          {sorted.map(([t, c]) => (
            <li key={t} className="flex items-center gap-2">
              <span className="text-slate-700 flex-1 truncate">{t}</span>
              <div className="flex-1 bg-slate-100 rounded h-1.5">
                <div
                  className="bg-blue-500 h-1.5 rounded"
                  style={{ width: `${(c / sorted[0][1]) * 100}%` }}
                />
              </div>
              <span className="text-slate-500 w-10 text-right">{c}</span>
            </li>
          ))}
        </ul>
      </div>

      {detail.notes_samples.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-slate-500 mb-1">情况说明（样例）</div>
          <ul className="space-y-1 text-xs">
            {detail.notes_samples.map((n, i) => (
              <li
                key={i}
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 whitespace-pre-wrap"
              >
                {n}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-slate-200 rounded p-2">
      <div className="text-slate-500">{label}</div>
      <div className="font-bold text-slate-900 text-base">{value}</div>
    </div>
  );
}
