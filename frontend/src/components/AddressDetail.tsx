import { useEffect } from "react";
import { MAX_COMPARE, useStore } from "../store";
import { PoiList } from "./PoiList";

export function AddressDetailView() {
  const detail = useStore((s) => s.addressDetail);
  const loadPoi = useStore((s) => s.loadPoi);
  const favs = useStore((s) => s.favorites);
  const toggleFav = useStore((s) => s.toggleFavoriteAddress);
  const selectSchool = useStore((s) => s.selectSchool);
  const compareIds = useStore((s) => s.compareIds);
  const addToCompare = useStore((s) => s.addToCompare);
  const removeFromCompare = useStore((s) => s.removeFromCompare);
  const enterCompareMode = useStore((s) => s.enterCompareMode);

  useEffect(() => {
    if (detail?.id && detail.lat && detail.lng) loadPoi(1000);
  }, [detail?.id, detail?.lat, detail?.lng, loadPoi]);

  if (!detail) return <div className="text-sm text-slate-500">加载中…</div>;

  const isFav = favs.addresses.includes(detail.id);
  const inCompare = compareIds.includes(detail.id);
  const compareFull = compareIds.length >= MAX_COMPARE;

  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-bold text-base text-slate-900">{detail.address}</h3>
          <div className="flex gap-1 shrink-0">
            <button
              className={
                "text-xs px-2 py-0.5 rounded border " +
                (inCompare
                  ? "bg-blue-100 border-blue-300 text-blue-800"
                  : compareFull
                    ? "border-slate-200 text-slate-300 cursor-not-allowed"
                    : "border-slate-300 text-slate-600")
              }
              disabled={!inCompare && compareFull}
              onClick={() => (inCompare ? removeFromCompare(detail.id) : addToCompare(detail.id))}
              title={
                inCompare
                  ? "从对比中移除"
                  : compareFull
                    ? `最多 ${MAX_COMPARE} 个`
                    : "加入对比"
              }
            >
              {inCompare ? "✓ 对比中" : "+ 对比"}
            </button>
            <button
              className={
                "text-xs px-2 py-0.5 rounded border " +
                (isFav ? "bg-amber-100 border-amber-300 text-amber-800" : "border-slate-300 text-slate-600")
              }
              onClick={() => toggleFav(detail.id)}
            >
              {isFav ? "★" : "☆"}
            </button>
          </div>
        </div>
        {compareIds.length >= 2 && !inCompare && (
          <button
            className="mt-1 text-[11px] text-blue-600 underline"
            onClick={() => enterCompareMode()}
          >
            查看 {compareIds.length} 个待对比项 →
          </button>
        )}
        {inCompare && compareIds.length >= 2 && (
          <button
            className="mt-1 text-[11px] text-blue-600 underline"
            onClick={() => enterCompareMode()}
          >
            进入对比视图（{compareIds.length}）→
          </button>
        )}
        <div className="text-slate-500 text-xs mt-0.5">{detail.township}</div>
        {detail.lat == null && (
          <div className="mt-2 text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-xs">
            该地段尚未地理编码，地图无法定位（运行 `make geocode` 后即可显示）。
          </div>
        )}
        {detail.is_nine_year && (
          <div className="mt-2 inline-block text-xs bg-violet-100 text-violet-700 px-2 py-0.5 rounded">
            九年一贯制
          </div>
        )}
        {detail.name_conflict && (
          <div className="mt-2 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded px-2 py-1">
            ⚠️ 两表小区名不一致，已并存展示，以官方公示为准
          </div>
        )}
      </div>

      <SchoolBlock
        title="对口小学"
        school={detail.primary_school}
        community={detail.primary_community_name}
        notes={detail.primary_notes}
        onClick={() => detail.primary_school && selectSchool(detail.primary_school.id)}
      />
      <SchoolBlock
        title="对口初中"
        school={detail.middle_school}
        community={detail.middle_community_name}
        notes={detail.middle_notes}
        onClick={() => detail.middle_school && selectSchool(detail.middle_school.id)}
      />

      <div>
        <h4 className="text-xs font-semibold text-slate-500 mb-1">附近交通（1km）</h4>
        <PoiList />
      </div>
    </div>
  );
}

function SchoolBlock({
  title,
  school,
  community,
  notes,
  onClick,
}: {
  title: string;
  school: { id: number; name: string } | null;
  community: string | null;
  notes: string | null;
  onClick: () => void;
}) {
  if (!school) {
    return (
      <div className="border border-slate-200 rounded p-2">
        <div className="text-xs text-slate-500">{title}</div>
        <div className="text-slate-400 text-sm">无对口</div>
      </div>
    );
  }
  return (
    <div className="border border-slate-200 rounded p-2 hover:bg-slate-50 cursor-pointer" onClick={onClick}>
      <div className="text-xs text-slate-500">{title}</div>
      <div className="font-medium text-slate-900">{school.name}</div>
      {community && <div className="text-xs text-slate-500 mt-0.5">小区名：{community}</div>}
      {notes && (
        <div className="mt-1 text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1 whitespace-pre-wrap">
          情况说明：{notes}
        </div>
      )}
    </div>
  );
}
