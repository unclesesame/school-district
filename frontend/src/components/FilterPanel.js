import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
        if (!master)
            return [];
        const m = new Map();
        for (const f of master.features)
            m.set(f.properties.township, (m.get(f.properties.township) || 0) + 1);
        return [...m.entries()]
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count);
    }, [master]);
    const filtered = allTownships.filter((t) => !townshipQuery || t.name.includes(townshipQuery));
    useEffect(() => {
        /* placeholder for future side-effects */
    }, []);
    function toggleTownship(t) {
        const next = new Set(filters.townships);
        next.has(t) ? next.delete(t) : next.add(t);
        setFilter("townships", next);
    }
    return (_jsxs("div", { className: "space-y-4 text-sm", children: [_jsxs("div", { children: [_jsx("h4", { className: "text-xs font-semibold text-slate-500 mb-1", children: "\u5B66\u6BB5" }), _jsx("div", { className: "flex gap-1", children: [
                            { v: null, label: "全部" },
                            { v: 1, label: "仅小学" },
                            { v: 6, label: "仅初中" },
                        ].map((o) => (_jsx("button", { className: "flex-1 text-xs py-1 rounded border " +
                                (filters.level === o.v
                                    ? "bg-blue-600 border-blue-600 text-white"
                                    : "border-slate-300 text-slate-700 bg-white"), onClick: () => setFilter("level", o.v), children: o.label }, String(o.v)))) })] }), _jsxs("div", { className: "space-y-1", children: [_jsxs("label", { className: "flex items-center gap-2 text-xs", children: [_jsx("input", { type: "checkbox", checked: filters.nineYearOnly, onChange: (e) => setFilter("nineYearOnly", e.target.checked) }), "\u4EC5\u4E5D\u5E74\u4E00\u8D2F\u5236"] }), _jsxs("label", { className: "flex items-center gap-2 text-xs", children: [_jsx("input", { type: "checkbox", checked: filters.withNotesOnly, onChange: (e) => setFilter("withNotesOnly", e.target.checked) }), "\u4EC5\u542B\u300C\u60C5\u51B5\u8BF4\u660E\u300D"] })] }), _jsxs("div", { children: [_jsxs("h4", { className: "text-xs font-semibold text-slate-500 mb-1", children: ["\u8857\u9547\uFF08", filters.townships.size, " \u9009\uFF09"] }), _jsx("input", { className: "w-full mb-1 text-xs border border-slate-300 rounded px-2 py-1", placeholder: "\u8FC7\u6EE4\u8857\u9547\u540D\u2026", value: townshipQuery, onChange: (e) => setTownshipQuery(e.target.value) }), _jsx("ul", { className: "max-h-48 overflow-y-auto border border-slate-200 rounded", children: filtered.map((t) => (_jsx("li", { children: _jsxs("label", { className: "flex items-center gap-2 px-2 py-1 text-xs hover:bg-slate-50 cursor-pointer", children: [_jsx("input", { type: "checkbox", checked: filters.townships.has(t.name), onChange: () => toggleTownship(t.name) }), _jsx("span", { className: "flex-1 truncate", children: t.name }), _jsx("span", { className: "text-slate-400", children: t.count })] }) }, t.name))) })] }), _jsx("div", { className: "flex gap-2", children: _jsx("button", { onClick: reset, className: "text-xs border border-slate-300 rounded px-2 py-1 text-slate-700 hover:bg-slate-50", children: "\u91CD\u7F6E\u7B5B\u9009" }) }), (favs.addresses.length > 0 || favs.schools.length > 0) && (_jsxs("div", { children: [_jsx("h4", { className: "text-xs font-semibold text-slate-500 mb-1", children: "\u6536\u85CF" }), _jsxs("div", { className: "space-y-1 text-xs", children: [favs.addresses.map((id) => (_jsxs("button", { onClick: () => selectAddress(id), className: "block w-full text-left border border-slate-200 rounded px-2 py-1 hover:bg-blue-50", children: ["\u2605 \u5730\u6BB5 #", id] }, "a" + id))), favs.schools.map((id) => (_jsxs("button", { onClick: () => selectSchool(id), className: "block w-full text-left border border-slate-200 rounded px-2 py-1 hover:bg-blue-50", children: ["\u2605 \u5B66\u6821 #", id] }, "s" + id)))] })] }))] }));
}
