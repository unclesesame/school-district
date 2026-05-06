import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
import type { SearchHit } from "../lib/search";

export function SearchBox() {
  const index = useStore((s) => s.index);
  const selectAddress = useStore((s) => s.selectAddress);
  const selectSchool = useStore((s) => s.selectSchool);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const hits: SearchHit[] = useMemo(() => {
    if (!index || q.trim().length < 1) return [];
    return index.search(q, 12);
  }, [index, q]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, []);

  function pick(h: SearchHit) {
    setOpen(false);
    setQ(h.entity.name);
    if (h.entity.kind === "address") selectAddress(h.entity.id);
    else selectSchool(h.entity.id);
  }

  return (
    <div ref={ref} className="bg-white border-b border-slate-200 px-3 py-2 relative z-30">
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="搜索：小区名、学校名、地段（支持拼音首字母如 cyxy）"
        className="w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
      />
      {open && hits.length > 0 && (
        <ul className="absolute left-3 right-3 top-full mt-1 max-h-80 overflow-auto rounded border border-slate-200 bg-white shadow-lg">
          {hits.map((h) => (
            <li
              key={`${h.entity.kind}-${h.entity.id}`}
              className="px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer flex items-center gap-2"
              onClick={() => pick(h)}
            >
              <span
                className={
                  "text-[10px] px-1.5 py-0.5 rounded font-mono " +
                  (h.entity.kind === "address"
                    ? "bg-emerald-100 text-emerald-700"
                    : h.entity.kind === "school" && h.entity.level === 1
                    ? "bg-amber-100 text-amber-700"
                    : "bg-violet-100 text-violet-700")
                }
              >
                {h.entity.kind === "address" ? "地段" : h.entity.level === 1 ? "小学" : "初中"}
              </span>
              <span className="font-medium text-slate-900 truncate">{h.entity.name}</span>
              <span className="ml-auto text-[11px] text-slate-500 truncate max-w-[40%]">
                {h.entity.sub}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && q.trim() && hits.length === 0 && (
        <div className="absolute left-3 right-3 top-full mt-1 rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow">
          无匹配结果
        </div>
      )}
    </div>
  );
}
