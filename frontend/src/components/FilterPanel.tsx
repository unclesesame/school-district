import { useEffect, useMemo, useState } from "react";
import { useStore } from "../store";

export function FilterPanel() {
  const master = useStore((s) => s.master);
  const filters = useStore((s) => s.filters);
  const setFilter = useStore((s) => s.setFilter);
  const reset = useStore((s) => s.resetFilters);
  const favs = useStore((s) => s.favorites);
  const selectAddress = useStore((s) => s.selectAddress);
  const selectSchool = useStore((s) => s.selectSchool);

  const [townshipQuery, setTownshipQuery] = useState("");

  const allTownships = useMemo(() => {
    if (!master) return [] as { name: string; count: number }[];
    const m = new Map<string, number>();
    for (const f of master.features) m.set(f.properties.township, (m.get(f.properties.township) || 0) + 1);
    return [...m.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [master]);

  const filtered = allTownships.filter((t) => !townshipQuery || t.name.includes(townshipQuery));

  useEffect(() => {
    /* placeholder for future side-effects */
  }, []);

  function toggleTownship(t: string) {
    const next = new Set(filters.townships);
    next.has(t) ? next.delete(t) : next.add(t);
    setFilter("townships", next);
  }

  return (
    <div className="space-y-4 text-sm">
      <div>
        <h4 className="text-xs font-semibold text-slate-500 mb-1">学段</h4>
        <div className="flex gap-1">
          {[
            { v: null, label: "全部" },
            { v: 1, label: "仅小学" },
            { v: 6, label: "仅初中" },
          ].map((o) => (
            <button
              key={String(o.v)}
              className={
                "flex-1 text-xs py-1 rounded border " +
                (filters.level === o.v
                  ? "bg-blue-600 border-blue-600 text-white"
                  : "border-slate-300 text-slate-700 bg-white")
              }
              onClick={() => setFilter("level", o.v as 1 | 6 | null)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={filters.nineYearOnly}
            onChange={(e) => setFilter("nineYearOnly", e.target.checked)}
          />
          仅九年一贯制
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={filters.withNotesOnly}
            onChange={(e) => setFilter("withNotesOnly", e.target.checked)}
          />
          仅含「情况说明」
        </label>
      </div>

      <div>
        <h4 className="text-xs font-semibold text-slate-500 mb-1">街镇（{filters.townships.size} 选）</h4>
        <input
          className="w-full mb-1 text-xs border border-slate-300 rounded px-2 py-1"
          placeholder="过滤街镇名…"
          value={townshipQuery}
          onChange={(e) => setTownshipQuery(e.target.value)}
        />
        <ul className="max-h-48 overflow-y-auto border border-slate-200 rounded">
          {filtered.map((t) => (
            <li key={t.name}>
              <label className="flex items-center gap-2 px-2 py-1 text-xs hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.townships.has(t.name)}
                  onChange={() => toggleTownship(t.name)}
                />
                <span className="flex-1 truncate">{t.name}</span>
                <span className="text-slate-400">{t.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex gap-2">
        <button
          onClick={reset}
          className="text-xs border border-slate-300 rounded px-2 py-1 text-slate-700 hover:bg-slate-50"
        >
          重置筛选
        </button>
      </div>

      {(favs.addresses.length > 0 || favs.schools.length > 0) && (
        <div>
          <h4 className="text-xs font-semibold text-slate-500 mb-1">收藏</h4>
          <div className="space-y-1 text-xs">
            {favs.addresses.map((id) => (
              <button
                key={"a" + id}
                onClick={() => selectAddress(id)}
                className="block w-full text-left border border-slate-200 rounded px-2 py-1 hover:bg-blue-50"
              >
                ★ 地段 #{id}
              </button>
            ))}
            {favs.schools.map((id) => (
              <button
                key={"s" + id}
                onClick={() => selectSchool(id)}
                className="block w-full text-left border border-slate-200 rounded px-2 py-1 hover:bg-blue-50"
              >
                ★ 学校 #{id}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
