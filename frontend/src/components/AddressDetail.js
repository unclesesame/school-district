import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
        if (detail?.id && detail.lat && detail.lng)
            loadPoi(1000);
    }, [detail?.id, detail?.lat, detail?.lng, loadPoi]);
    if (!detail)
        return _jsx("div", { className: "text-sm text-slate-500", children: "\u52A0\u8F7D\u4E2D\u2026" });
    const isFav = favs.addresses.includes(detail.id);
    const inCompare = compareIds.includes(detail.id);
    const compareFull = compareIds.length >= MAX_COMPARE;
    return (_jsxs("div", { className: "space-y-4 text-sm", children: [_jsxs("div", { children: [_jsxs("div", { className: "flex items-baseline justify-between gap-2", children: [_jsx("h3", { className: "font-bold text-base text-slate-900", children: detail.address }), _jsxs("div", { className: "flex gap-1 shrink-0", children: [_jsx("button", { className: "text-xs px-2 py-0.5 rounded border " +
                                            (inCompare
                                                ? "bg-blue-100 border-blue-300 text-blue-800"
                                                : compareFull
                                                    ? "border-slate-200 text-slate-300 cursor-not-allowed"
                                                    : "border-slate-300 text-slate-600"), disabled: !inCompare && compareFull, onClick: () => (inCompare ? removeFromCompare(detail.id) : addToCompare(detail.id)), title: inCompare
                                            ? "从对比中移除"
                                            : compareFull
                                                ? `最多 ${MAX_COMPARE} 个`
                                                : "加入对比", children: inCompare ? "✓ 对比中" : "+ 对比" }), _jsx("button", { className: "text-xs px-2 py-0.5 rounded border " +
                                            (isFav ? "bg-amber-100 border-amber-300 text-amber-800" : "border-slate-300 text-slate-600"), onClick: () => toggleFav(detail.id), children: isFav ? "★" : "☆" })] })] }), compareIds.length >= 2 && !inCompare && (_jsxs("button", { className: "mt-1 text-[11px] text-blue-600 underline", onClick: () => enterCompareMode(), children: ["\u67E5\u770B ", compareIds.length, " \u4E2A\u5F85\u5BF9\u6BD4\u9879 \u2192"] })), inCompare && compareIds.length >= 2 && (_jsxs("button", { className: "mt-1 text-[11px] text-blue-600 underline", onClick: () => enterCompareMode(), children: ["\u8FDB\u5165\u5BF9\u6BD4\u89C6\u56FE\uFF08", compareIds.length, "\uFF09\u2192"] })), _jsx("div", { className: "text-slate-500 text-xs mt-0.5", children: detail.township }), detail.lat == null && (_jsx("div", { className: "mt-2 text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-xs", children: "\u8BE5\u5730\u6BB5\u5C1A\u672A\u5730\u7406\u7F16\u7801\uFF0C\u5730\u56FE\u65E0\u6CD5\u5B9A\u4F4D\uFF08\u8FD0\u884C `make geocode` \u540E\u5373\u53EF\u663E\u793A\uFF09\u3002" })), detail.is_nine_year && (_jsx("div", { className: "mt-2 inline-block text-xs bg-violet-100 text-violet-700 px-2 py-0.5 rounded", children: "\u4E5D\u5E74\u4E00\u8D2F\u5236" })), detail.name_conflict && (_jsx("div", { className: "mt-2 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded px-2 py-1", children: "\u26A0\uFE0F \u4E24\u8868\u5C0F\u533A\u540D\u4E0D\u4E00\u81F4\uFF0C\u5DF2\u5E76\u5B58\u5C55\u793A\uFF0C\u4EE5\u5B98\u65B9\u516C\u793A\u4E3A\u51C6" }))] }), _jsx(SchoolBlock, { title: "\u5BF9\u53E3\u5C0F\u5B66", school: detail.primary_school, community: detail.primary_community_name, notes: detail.primary_notes, onClick: () => detail.primary_school && selectSchool(detail.primary_school.id) }), _jsx(SchoolBlock, { title: "\u5BF9\u53E3\u521D\u4E2D", school: detail.middle_school, community: detail.middle_community_name, notes: detail.middle_notes, onClick: () => detail.middle_school && selectSchool(detail.middle_school.id) }), _jsxs("div", { children: [_jsx("h4", { className: "text-xs font-semibold text-slate-500 mb-1", children: "\u9644\u8FD1\u4EA4\u901A\uFF081km\uFF09" }), _jsx(PoiList, {})] })] }));
}
function SchoolBlock({ title, school, community, notes, onClick, }) {
    if (!school) {
        return (_jsxs("div", { className: "border border-slate-200 rounded p-2", children: [_jsx("div", { className: "text-xs text-slate-500", children: title }), _jsx("div", { className: "text-slate-400 text-sm", children: "\u65E0\u5BF9\u53E3" })] }));
    }
    return (_jsxs("div", { className: "border border-slate-200 rounded p-2 hover:bg-slate-50 cursor-pointer", onClick: onClick, children: [_jsx("div", { className: "text-xs text-slate-500", children: title }), _jsx("div", { className: "font-medium text-slate-900", children: school.name }), community && _jsxs("div", { className: "text-xs text-slate-500 mt-0.5", children: ["\u5C0F\u533A\u540D\uFF1A", community] }), notes && (_jsxs("div", { className: "mt-1 text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1 whitespace-pre-wrap", children: ["\u60C5\u51B5\u8BF4\u660E\uFF1A", notes] }))] }));
}
