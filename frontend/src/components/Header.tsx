import { useState } from "react";
import { useStore } from "../store";

export function Header() {
  const master = useStore((s) => s.master);
  const createShare = useStore((s) => s.createShare);
  const count = master?.features.length ?? 0;

  const [busy, setBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      } catch {
        // clipboard may be unavailable (insecure context); user can copy manually
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="bg-slate-800 text-white px-4 py-2 flex items-baseline gap-3">
        <h1 className="text-lg font-semibold">浦东学区房地图</h1>
        <span className="text-xs text-slate-300">2026 招生公示</span>
        {count > 0 && (
          <span className="text-xs text-slate-400 ml-auto">已索引 {count} 条地段</span>
        )}
        <button
          className="text-xs bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:text-slate-300 px-2 py-1 rounded"
          onClick={onShare}
          disabled={busy}
          title="把当前选中、对比、筛选状态生成可分享链接"
        >
          {busy ? "生成中…" : "分享当前视图"}
        </button>
      </header>

      {(shareUrl || error) && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => {
            setShareUrl(null);
            setError(null);
          }}
        >
          <div
            className="bg-white rounded-lg shadow-xl max-w-md w-full p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-slate-900">分享当前视图</h3>
              <button
                className="text-slate-400 hover:text-slate-700"
                onClick={() => {
                  setShareUrl(null);
                  setError(null);
                }}
              >
                ✕
              </button>
            </div>
            {error && <div className="text-sm text-rose-600">{error}</div>}
            {shareUrl && (
              <>
                <p className="text-xs text-slate-500 mb-2">
                  对方打开此链接即可还原你当前的选中、对比与筛选状态。
                </p>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={shareUrl}
                    className="flex-1 text-xs border border-slate-300 rounded px-2 py-1 font-mono"
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <button
                    className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-500"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(shareUrl);
                        setCopied(true);
                      } catch {
                        setError("复制失败，请手动选中文本复制");
                      }
                    }}
                  >
                    复制
                  </button>
                </div>
                {copied && (
                  <div className="text-xs text-emerald-600 mt-2">已复制到剪贴板</div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
