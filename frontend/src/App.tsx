import { useEffect } from "react";
import { useStore } from "./store";
import { api } from "./api/client";
import type { SharedState } from "./types";
import { Header } from "./components/Header";
import { SearchBox } from "./components/SearchBox";
import { MapView } from "./components/MapView";
import { SidePanel } from "./components/SidePanel";
import { Footer } from "./components/Footer";

/**
 * Parse the URL hash and dispatch the matching store action.
 *
 * Supported forms:
 *   #share/{token}          — fetch decode → applySharedState
 *   #address/{id}           — selectAddress
 *   #school/{id}            — selectSchool
 *   #compare?ids=1,2,3      — applySharedState({compareIds})
 *
 * Side-effect-only (no React state). Errors are logged but never thrown so a
 * malformed link doesn't blank the app.
 */
async function applyHash(hash: string) {
  if (!hash || hash === "#") return;
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const store = useStore.getState();

  if (raw.startsWith("share/")) {
    const token = raw.slice("share/".length);
    if (!token) return;
    try {
      const { state } = await api.shareDecode(token);
      await store.applySharedState(state);
    } catch (e) {
      console.error("share decode failed:", e);
    }
    return;
  }

  if (raw.startsWith("address/")) {
    const id = Number(raw.slice("address/".length));
    if (Number.isFinite(id)) await store.selectAddress(id);
    return;
  }

  if (raw.startsWith("school/")) {
    const id = Number(raw.slice("school/".length));
    if (Number.isFinite(id)) await store.selectSchool(id);
    return;
  }

  if (raw.startsWith("compare")) {
    const q = raw.split("?")[1] || "";
    const params = new URLSearchParams(q);
    const ids = (params.get("ids") || "")
      .split(",")
      .map((s) => Number(s))
      .filter(Number.isFinite);
    if (ids.length > 0) {
      const state: SharedState = { compareIds: ids };
      await store.applySharedState(state);
    }
  }
}

export default function App() {
  const loadMaster = useStore((s) => s.loadMaster);
  const loading = useStore((s) => s.loadingMaster);
  const err = useStore((s) => s.loadError);
  const master = useStore((s) => s.master);

  useEffect(() => {
    loadMaster();
  }, [loadMaster]);

  // Apply initial hash + react to hashchange. Runs in parallel with loadMaster
  // since the routed actions either don't need master (selectAddress / selectSchool
  // hit the API directly) or react to it once it arrives.
  useEffect(() => {
    applyHash(window.location.hash);
    const onHash = () => applyHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="flex flex-col h-full">
      <Header />
      <SearchBox />

      <div className="flex flex-1 min-h-0 relative">
        <div className="flex-1 relative">
          {loading && !master && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 text-slate-700">
              加载学区数据中…
            </div>
          )}
          {err && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 bg-red-600 text-white text-sm px-3 py-1 rounded shadow">
              加载失败：{err}
            </div>
          )}
          <MapView />
        </div>
        <SidePanel />
      </div>

      <Footer />
    </div>
  );
}
