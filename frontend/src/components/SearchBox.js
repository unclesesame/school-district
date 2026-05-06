import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store";
export function SearchBox() {
    const index = useStore((s) => s.index);
    const selectAddress = useStore((s) => s.selectAddress);
    const selectSchool = useStore((s) => s.selectSchool);
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const hits = useMemo(() => {
        if (!index || q.trim().length < 1)
            return [];
        return index.search(q, 12);
    }, [index, q]);
    useEffect(() => {
        function onClick(e) {
            if (ref.current && !ref.current.contains(e.target))
                setOpen(false);
        }
        window.addEventListener("mousedown", onClick);
        return () => window.removeEventListener("mousedown", onClick);
    }, []);
    function pick(h) {
        setOpen(false);
        setQ(h.entity.name);
        if (h.entity.kind === "address")
            selectAddress(h.entity.id);
        else
            selectSchool(h.entity.id);
    }
    return (_jsxs("div", { ref: ref, className: "bg-white border-b border-slate-200 px-3 py-2 relative z-30", children: [_jsx("input", { type: "search", value: q, onChange: (e) => {
                    setQ(e.target.value);
                    setOpen(true);
                }, onFocus: () => setOpen(true), placeholder: "\u641C\u7D22\uFF1A\u5C0F\u533A\u540D\u3001\u5B66\u6821\u540D\u3001\u5730\u6BB5\uFF08\u652F\u6301\u62FC\u97F3\u9996\u5B57\u6BCD\u5982 cyxy\uFF09", className: "w-full rounded border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" }), open && hits.length > 0 && (_jsx("ul", { className: "absolute left-3 right-3 top-full mt-1 max-h-80 overflow-auto rounded border border-slate-200 bg-white shadow-lg", children: hits.map((h) => (_jsxs("li", { className: "px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer flex items-center gap-2", onClick: () => pick(h), children: [_jsx("span", { className: "text-[10px] px-1.5 py-0.5 rounded font-mono " +
                                (h.entity.kind === "address"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : h.entity.kind === "school" && h.entity.level === 1
                                        ? "bg-amber-100 text-amber-700"
                                        : "bg-violet-100 text-violet-700"), children: h.entity.kind === "address" ? "地段" : h.entity.level === 1 ? "小学" : "初中" }), _jsx("span", { className: "font-medium text-slate-900 truncate", children: h.entity.name }), _jsx("span", { className: "ml-auto text-[11px] text-slate-500 truncate max-w-[40%]", children: h.entity.sub })] }, `${h.entity.kind}-${h.entity.id}`))) })), open && q.trim() && hits.length === 0 && (_jsx("div", { className: "absolute left-3 right-3 top-full mt-1 rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow", children: "\u65E0\u5339\u914D\u7ED3\u679C" }))] }));
}
