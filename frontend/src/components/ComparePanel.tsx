import { useStore } from "../store";
import type { AddressDetail } from "../types";

export function ComparePanel() {
  const items = useStore((s) => s.compareData);
  const loading = useStore((s) => s.compareLoading);
  const remove = useStore((s) => s.removeFromCompare);
  const exit = useStore((s) => s.exitCompareMode);
  const clear = useStore((s) => s.clearCompare);

  if (loading && items.length === 0) {
    return <div className="text-sm text-slate-500">加载对比数据中…</div>;
  }
  if (items.length === 0) {
    return (
      <div className="text-sm text-slate-500">
        当前对比列表为空。
        <button className="ml-2 text-blue-600 underline" onClick={exit}>
          返回
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <div className="text-xs text-slate-500">已对比 {items.length} 个地段</div>
        <div className="flex gap-2">
          <button
            className="text-xs px-2 py-0.5 border border-slate-300 rounded text-slate-600"
            onClick={exit}
          >
            退出对比
          </button>
          <button
            className="text-xs px-2 py-0.5 border border-rose-300 rounded text-rose-600"
            onClick={clear}
          >
            全部清除
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {items.map((it) => (
          <CompareCard key={it.id} item={it} onRemove={() => remove(it.id)} />
        ))}
      </div>

      <ComparisonMatrix items={items} />
    </div>
  );
}

function CompareCard({
  item,
  onRemove,
}: {
  item: AddressDetail;
  onRemove: () => void;
}) {
  return (
    <div className="border border-slate-200 rounded p-2 bg-white">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-medium text-slate-900 text-sm truncate" title={item.address}>
          {item.address}
        </div>
        <button
          className="text-xs text-slate-400 hover:text-rose-600 shrink-0"
          onClick={onRemove}
          title="移除"
        >
          ✕
        </button>
      </div>
      <div className="text-xs text-slate-500">{item.township}</div>
      <div className="mt-1 flex gap-1 flex-wrap">
        {item.is_nine_year && (
          <span className="text-[10px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded">
            九年一贯制
          </span>
        )}
        {item.name_conflict && (
          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
            ⚠️ 小区名冲突
          </span>
        )}
        {item.lat == null && (
          <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">
            未地理编码
          </span>
        )}
      </div>
      <SchoolLine
        label="小学"
        name={item.primary_school?.name}
        community={item.primary_community_name}
        notes={item.primary_notes}
      />
      <SchoolLine
        label="初中"
        name={item.middle_school?.name}
        community={item.middle_community_name}
        notes={item.middle_notes}
      />
    </div>
  );
}

function SchoolLine({
  label,
  name,
  community,
  notes,
}: {
  label: string;
  name?: string;
  community?: string | null;
  notes?: string | null;
}) {
  if (!name) {
    return (
      <div className="mt-1 text-xs">
        <span className="text-slate-400">{label}：无对口</span>
      </div>
    );
  }
  return (
    <div className="mt-1 text-xs">
      <span className="text-slate-500">{label}：</span>
      <span className="text-slate-900 font-medium">{name}</span>
      {community && (
        <span className="text-slate-500"> · {community}</span>
      )}
      {notes && (
        <div className="mt-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 whitespace-pre-wrap">
          {notes}
        </div>
      )}
    </div>
  );
}

function ComparisonMatrix({ items }: { items: AddressDetail[] }) {
  // Compact attribute matrix; useful when 3-4 items make per-card scanning hard.
  if (items.length < 2) return null;
  const rows: { label: string; cell: (it: AddressDetail) => React.ReactNode }[] = [
    { label: "街镇", cell: (it) => it.township ?? "—" },
    { label: "对口小学", cell: (it) => it.primary_school?.name ?? "—" },
    { label: "对口初中", cell: (it) => it.middle_school?.name ?? "—" },
    {
      label: "九年一贯",
      cell: (it) => (it.is_nine_year ? "✓" : "—"),
    },
    {
      label: "含说明",
      cell: (it) => (it.primary_notes || it.middle_notes ? "✓" : "—"),
    },
  ];

  return (
    <div className="border border-slate-200 rounded overflow-hidden">
      <table className="w-full text-[11px]">
        <thead className="bg-slate-50">
          <tr>
            <th className="text-left px-2 py-1 text-slate-500 font-normal">维度</th>
            {items.map((it, i) => (
              <th key={it.id} className="text-left px-2 py-1 text-slate-500 font-normal">
                #{i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-slate-100">
              <td className="px-2 py-1 text-slate-500">{r.label}</td>
              {items.map((it) => (
                <td key={it.id} className="px-2 py-1 text-slate-800 align-top">
                  {r.cell(it)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
