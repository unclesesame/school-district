import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useStore } from "../store";
export function ComparePanel() {
    const items = useStore((s) => s.compareData);
    const loading = useStore((s) => s.compareLoading);
    const remove = useStore((s) => s.removeFromCompare);
    const exit = useStore((s) => s.exitCompareMode);
    const clear = useStore((s) => s.clearCompare);
    if (loading && items.length === 0) {
        return _jsx("div", { className: "text-sm text-slate-500", children: "\u52A0\u8F7D\u5BF9\u6BD4\u6570\u636E\u4E2D\u2026" });
    }
    if (items.length === 0) {
        return (_jsxs("div", { className: "text-sm text-slate-500", children: ["\u5F53\u524D\u5BF9\u6BD4\u5217\u8868\u4E3A\u7A7A\u3002", _jsx("button", { className: "ml-2 text-blue-600 underline", onClick: exit, children: "\u8FD4\u56DE" })] }));
    }
    return (_jsxs("div", { className: "space-y-3 text-sm", children: [_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { className: "text-xs text-slate-500", children: ["\u5DF2\u5BF9\u6BD4 ", items.length, " \u4E2A\u5730\u6BB5"] }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { className: "text-xs px-2 py-0.5 border border-slate-300 rounded text-slate-600", onClick: exit, children: "\u9000\u51FA\u5BF9\u6BD4" }), _jsx("button", { className: "text-xs px-2 py-0.5 border border-rose-300 rounded text-rose-600", onClick: clear, children: "\u5168\u90E8\u6E05\u9664" })] })] }), _jsx("div", { className: "grid grid-cols-1 gap-2", children: items.map((it) => (_jsx(CompareCard, { item: it, onRemove: () => remove(it.id) }, it.id))) }), _jsx(ComparisonMatrix, { items: items })] }));
}
function CompareCard({ item, onRemove, }) {
    return (_jsxs("div", { className: "border border-slate-200 rounded p-2 bg-white", children: [_jsxs("div", { className: "flex items-baseline justify-between gap-2", children: [_jsx("div", { className: "font-medium text-slate-900 text-sm truncate", title: item.address, children: item.address }), _jsx("button", { className: "text-xs text-slate-400 hover:text-rose-600 shrink-0", onClick: onRemove, title: "\u79FB\u9664", children: "\u2715" })] }), _jsx("div", { className: "text-xs text-slate-500", children: item.township }), _jsxs("div", { className: "mt-1 flex gap-1 flex-wrap", children: [item.is_nine_year && (_jsx("span", { className: "text-[10px] bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded", children: "\u4E5D\u5E74\u4E00\u8D2F\u5236" })), item.name_conflict && (_jsx("span", { className: "text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded", children: "\u26A0\uFE0F \u5C0F\u533A\u540D\u51B2\u7A81" })), item.lat == null && (_jsx("span", { className: "text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded", children: "\u672A\u5730\u7406\u7F16\u7801" }))] }), _jsx(SchoolLine, { label: "\u5C0F\u5B66", name: item.primary_school?.name, community: item.primary_community_name, notes: item.primary_notes }), _jsx(SchoolLine, { label: "\u521D\u4E2D", name: item.middle_school?.name, community: item.middle_community_name, notes: item.middle_notes })] }));
}
function SchoolLine({ label, name, community, notes, }) {
    if (!name) {
        return (_jsx("div", { className: "mt-1 text-xs", children: _jsxs("span", { className: "text-slate-400", children: [label, "\uFF1A\u65E0\u5BF9\u53E3"] }) }));
    }
    return (_jsxs("div", { className: "mt-1 text-xs", children: [_jsxs("span", { className: "text-slate-500", children: [label, "\uFF1A"] }), _jsx("span", { className: "text-slate-900 font-medium", children: name }), community && (_jsxs("span", { className: "text-slate-500", children: [" \u00B7 ", community] })), notes && (_jsx("div", { className: "mt-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 whitespace-pre-wrap", children: notes }))] }));
}
function ComparisonMatrix({ items }) {
    // Compact attribute matrix; useful when 3-4 items make per-card scanning hard.
    if (items.length < 2)
        return null;
    const rows = [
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
    return (_jsx("div", { className: "border border-slate-200 rounded overflow-hidden", children: _jsxs("table", { className: "w-full text-[11px]", children: [_jsx("thead", { className: "bg-slate-50", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-2 py-1 text-slate-500 font-normal", children: "\u7EF4\u5EA6" }), items.map((it, i) => (_jsxs("th", { className: "text-left px-2 py-1 text-slate-500 font-normal", children: ["#", i + 1] }, it.id)))] }) }), _jsx("tbody", { children: rows.map((r) => (_jsxs("tr", { className: "border-t border-slate-100", children: [_jsx("td", { className: "px-2 py-1 text-slate-500", children: r.label }), items.map((it) => (_jsx("td", { className: "px-2 py-1 text-slate-800 align-top", children: r.cell(it) }, it.id)))] }, r.label))) })] }) }));
}
