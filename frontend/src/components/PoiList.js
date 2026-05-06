import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useStore } from "../store";
export function PoiList() {
    const poi = useStore((s) => s.poi);
    const loading = useStore((s) => s.poiLoading);
    if (loading)
        return _jsx("div", { className: "text-xs text-slate-500", children: "\u52A0\u8F7D\u4E2D\u2026" });
    if (!poi)
        return _jsx("div", { className: "text-xs text-slate-500", children: "\u65E0" });
    return (_jsxs("div", { className: "space-y-2", children: [_jsx(Group, { title: "\u5730\u94C1", items: poi.pois.subway || [], accent: "text-blue-700" }), _jsx(Group, { title: "\u516C\u4EA4", items: poi.pois.bus || [], accent: "text-emerald-700" })] }));
}
function Group({ title, items, accent, }) {
    if (items.length === 0)
        return _jsxs("div", { className: "text-xs " + accent, children: [title, "\uFF1A\u9644\u8FD1\u65E0"] });
    return (_jsxs("div", { children: [_jsxs("div", { className: "text-xs font-semibold " + accent, children: [title, "\uFF08", items.length, "\uFF09"] }), _jsx("ul", { className: "text-xs text-slate-700 mt-0.5 space-y-0.5", children: items.slice(0, 6).map((p, i) => (_jsxs("li", { className: "flex justify-between gap-2", children: [_jsx("span", { className: "truncate", children: p.name.replace(/\(.+?\)$/, "") }), _jsxs("span", { className: "text-slate-500 shrink-0", children: [p.distance ?? "?", " m"] })] }, i))) })] }));
}
