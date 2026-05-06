import { useStore } from "../store";

export function PoiList() {
  const poi = useStore((s) => s.poi);
  const loading = useStore((s) => s.poiLoading);

  if (loading) return <div className="text-xs text-slate-500">加载中…</div>;
  if (!poi) return <div className="text-xs text-slate-500">无</div>;

  return (
    <div className="space-y-2">
      <Group title="地铁" items={poi.pois.subway || []} accent="text-blue-700" />
      <Group title="公交" items={poi.pois.bus || []} accent="text-emerald-700" />
    </div>
  );
}

function Group({
  title,
  items,
  accent,
}: {
  title: string;
  items: { name: string; distance: number | null }[];
  accent: string;
}) {
  if (items.length === 0)
    return <div className={"text-xs " + accent}>{title}：附近无</div>;
  return (
    <div>
      <div className={"text-xs font-semibold " + accent}>{title}（{items.length}）</div>
      <ul className="text-xs text-slate-700 mt-0.5 space-y-0.5">
        {items.slice(0, 6).map((p, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="truncate">{p.name.replace(/\(.+?\)$/, "")}</span>
            <span className="text-slate-500 shrink-0">{p.distance ?? "?"} m</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
