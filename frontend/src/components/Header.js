import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from "react";
import { useStore } from "../store";
export function Header() {
    const master = useStore((s) => s.master);
    const createShare = useStore((s) => s.createShare);
    const count = master?.features.length ?? 0;
    const [busy, setBusy] = useState(false);
    const [shareUrl, setShareUrl] = useState(null);
    const [error, setError] = useState(null);
    const [copied, setCopied] = useState(false);
    async function onShare() {
        setBusy(true);
        setError(null);
        setCopied(false);
        try {
            const token = await createShare();
            const url = `${window.location.origin}/#share/${token}`;
            setShareUrl(url);
            try {
                await navigator.clipboard?.writeText(url);
                setCopied(true);
            }
            catch {
                // clipboard may be unavailable (insecure context); user can copy manually
            }
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
        }
    }
    return (_jsxs(_Fragment, { children: [_jsxs("header", { className: "bg-slate-800 text-white px-4 py-2 flex items-baseline gap-3", children: [_jsx("h1", { className: "text-lg font-semibold", children: "\u6D66\u4E1C\u5B66\u533A\u623F\u5730\u56FE" }), _jsx("span", { className: "text-xs text-slate-300", children: "2026 \u62DB\u751F\u516C\u793A" }), count > 0 && (_jsxs("span", { className: "text-xs text-slate-400 ml-auto", children: ["\u5DF2\u7D22\u5F15 ", count, " \u6761\u5730\u6BB5"] })), _jsx("button", { className: "text-xs bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:text-slate-300 px-2 py-1 rounded", onClick: onShare, disabled: busy, title: "\u628A\u5F53\u524D\u9009\u4E2D\u3001\u5BF9\u6BD4\u3001\u7B5B\u9009\u72B6\u6001\u751F\u6210\u53EF\u5206\u4EAB\u94FE\u63A5", children: busy ? "生成中…" : "分享当前视图" })] }), (shareUrl || error) && (_jsx("div", { className: "fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4", onClick: () => {
                    setShareUrl(null);
                    setError(null);
                }, children: _jsxs("div", { className: "bg-white rounded-lg shadow-xl max-w-md w-full p-4", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-2", children: [_jsx("h3", { className: "font-semibold text-slate-900", children: "\u5206\u4EAB\u5F53\u524D\u89C6\u56FE" }), _jsx("button", { className: "text-slate-400 hover:text-slate-700", onClick: () => {
                                        setShareUrl(null);
                                        setError(null);
                                    }, children: "\u2715" })] }), error && _jsx("div", { className: "text-sm text-rose-600", children: error }), shareUrl && (_jsxs(_Fragment, { children: [_jsx("p", { className: "text-xs text-slate-500 mb-2", children: "\u5BF9\u65B9\u6253\u5F00\u6B64\u94FE\u63A5\u5373\u53EF\u8FD8\u539F\u4F60\u5F53\u524D\u7684\u9009\u4E2D\u3001\u5BF9\u6BD4\u4E0E\u7B5B\u9009\u72B6\u6001\u3002" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("input", { readOnly: true, value: shareUrl, className: "flex-1 text-xs border border-slate-300 rounded px-2 py-1 font-mono", onFocus: (e) => e.currentTarget.select() }), _jsx("button", { className: "text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-500", onClick: async () => {
                                                try {
                                                    await navigator.clipboard.writeText(shareUrl);
                                                    setCopied(true);
                                                }
                                                catch {
                                                    setError("复制失败，请手动选中文本复制");
                                                }
                                            }, children: "\u590D\u5236" })] }), copied && (_jsx("div", { className: "text-xs text-emerald-600 mt-2", children: "\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F" }))] }))] }) }))] }));
}
