import { create } from "zustand";
import { api } from "../api/client";
import { cacheGet, cacheSet } from "../lib/cache";
import { buildIndex } from "../lib/search";
const MASTER_KEY = "master_v1";
const FAV_KEY = "school-district:favorites";
const TTL_MS = 24 * 3600 * 1000;
const MAX_COMPARE = 4;
function loadFavs() {
    try {
        const v = JSON.parse(localStorage.getItem(FAV_KEY) || "null");
        if (v && Array.isArray(v.addresses) && Array.isArray(v.schools))
            return v;
    }
    catch {
        /* ignore */
    }
    return { addresses: [], schools: [] };
}
function saveFavs(v) {
    localStorage.setItem(FAV_KEY, JSON.stringify(v));
}
export const useStore = create((set, get) => ({
    master: null,
    index: null,
    loadingMaster: false,
    loadError: null,
    selectedAddressId: null,
    selectedSchoolId: null,
    addressDetail: null,
    schoolDetail: null,
    schoolZones: null,
    poi: null,
    poiLoading: false,
    compareIds: [],
    compareData: [],
    compareLoading: false,
    compareMode: false,
    filters: {
        townships: new Set(),
        level: null,
        nineYearOnly: false,
        withNotesOnly: false,
    },
    panelOpen: false,
    favorites: loadFavs(),
    shareToken: null,
    async loadMaster() {
        if (get().master)
            return;
        set({ loadingMaster: true, loadError: null });
        const cached = await cacheGet(MASTER_KEY);
        if (cached && Date.now() - cached.fetchedAt < TTL_MS) {
            set({
                master: cached.data,
                index: buildIndex(cached.data.features),
                loadingMaster: false,
            });
            // refresh in background
            api
                .master()
                .then((data) => {
                cacheSet(MASTER_KEY, { fetchedAt: Date.now(), data });
                set({ master: data, index: buildIndex(data.features) });
            })
                .catch(() => { });
            return;
        }
        try {
            const data = await api.master();
            await cacheSet(MASTER_KEY, { fetchedAt: Date.now(), data });
            set({ master: data, index: buildIndex(data.features), loadingMaster: false });
        }
        catch (e) {
            set({ loadError: e.message, loadingMaster: false });
        }
    },
    async selectAddress(id) {
        set({
            selectedAddressId: id,
            selectedSchoolId: null,
            addressDetail: null,
            schoolDetail: null,
            schoolZones: null,
            poi: null,
            compareMode: false,
            panelOpen: id !== null,
        });
        if (id !== null) {
            try {
                const detail = await api.address(id);
                set({ addressDetail: detail });
            }
            catch (e) {
                set({ loadError: e.message });
            }
        }
    },
    async selectSchool(id) {
        set({
            selectedSchoolId: id,
            selectedAddressId: null,
            schoolDetail: null,
            schoolZones: null,
            addressDetail: null,
            poi: null,
            compareMode: false,
            panelOpen: id !== null,
        });
        if (id !== null) {
            try {
                const [detail, zones] = await Promise.all([api.school(id), api.zones(id)]);
                set({ schoolDetail: detail, schoolZones: zones });
            }
            catch (e) {
                set({ loadError: e.message });
            }
        }
    },
    async loadPoi(radius = 1000) {
        const id = get().selectedAddressId;
        if (id === null)
            return;
        set({ poiLoading: true });
        try {
            const data = await api.poi(id, radius);
            set({ poi: data, poiLoading: false });
        }
        catch (e) {
            set({ poiLoading: false, loadError: e.message });
        }
    },
    setFilter(k, v) {
        set({ filters: { ...get().filters, [k]: v } });
    },
    resetFilters() {
        set({
            filters: { townships: new Set(), level: null, nineYearOnly: false, withNotesOnly: false },
        });
    },
    toggleFavoriteAddress(id) {
        const f = { ...get().favorites };
        f.addresses = f.addresses.includes(id) ? f.addresses.filter((x) => x !== id) : [...f.addresses, id];
        saveFavs(f);
        set({ favorites: f });
    },
    toggleFavoriteSchool(id) {
        const f = { ...get().favorites };
        f.schools = f.schools.includes(id) ? f.schools.filter((x) => x !== id) : [...f.schools, id];
        saveFavs(f);
        set({ favorites: f });
    },
    setPanelOpen(open) {
        set({ panelOpen: open });
    },
    // ---- F8 compare ----
    async addToCompare(id) {
        const cur = get().compareIds;
        if (cur.includes(id))
            return;
        if (cur.length >= MAX_COMPARE) {
            set({ loadError: `最多对比 ${MAX_COMPARE} 个地段` });
            return;
        }
        set({ compareIds: [...cur, id] });
        if (get().compareMode)
            await get().reloadCompare();
    },
    async removeFromCompare(id) {
        const next = get().compareIds.filter((x) => x !== id);
        set({ compareIds: next });
        if (get().compareMode) {
            if (next.length === 0) {
                get().exitCompareMode();
            }
            else {
                await get().reloadCompare();
            }
        }
    },
    clearCompare() {
        set({ compareIds: [], compareData: [], compareMode: false });
    },
    async enterCompareMode() {
        if (get().compareIds.length === 0)
            return;
        set({
            compareMode: true,
            selectedAddressId: null,
            selectedSchoolId: null,
            addressDetail: null,
            schoolDetail: null,
            schoolZones: null,
            panelOpen: true,
        });
        await get().reloadCompare();
    },
    exitCompareMode() {
        set({ compareMode: false });
    },
    async reloadCompare() {
        const ids = get().compareIds;
        if (ids.length === 0) {
            set({ compareData: [] });
            return;
        }
        set({ compareLoading: true });
        try {
            const data = await api.compare(ids);
            set({ compareData: data.items, compareLoading: false });
        }
        catch (e) {
            set({ compareLoading: false, loadError: e.message });
        }
    },
    // ---- F12 share ----
    async createShare() {
        const s = get();
        const state = {
            selectedAddressId: s.selectedAddressId,
            selectedSchoolId: s.selectedSchoolId,
            compareIds: s.compareIds.length > 0 ? s.compareIds : undefined,
            filters: {
                townships: Array.from(s.filters.townships).sort(),
                level: s.filters.level,
                nineYearOnly: s.filters.nineYearOnly,
                withNotesOnly: s.filters.withNotesOnly,
            },
        };
        const { token } = await api.shareEncode(state);
        set({ shareToken: token });
        return token;
    },
    async applySharedState(state) {
        if (state.filters) {
            set({
                filters: {
                    townships: new Set(state.filters.townships ?? []),
                    level: state.filters.level ?? null,
                    nineYearOnly: !!state.filters.nineYearOnly,
                    withNotesOnly: !!state.filters.withNotesOnly,
                },
            });
        }
        if (state.compareIds && state.compareIds.length > 0) {
            set({ compareIds: state.compareIds.slice(0, MAX_COMPARE) });
            await get().enterCompareMode();
            return;
        }
        if (state.selectedAddressId != null) {
            await get().selectAddress(state.selectedAddressId);
            return;
        }
        if (state.selectedSchoolId != null) {
            await get().selectSchool(state.selectedSchoolId);
            return;
        }
    },
}));
/** Apply current filters to the master features. */
export function filterFeatures(state) {
    if (!state.master)
        return [];
    const { townships, level, nineYearOnly, withNotesOnly } = state.filters;
    return state.master.features.filter((f) => {
        const p = f.properties;
        if (townships.size > 0 && !townships.has(p.township))
            return false;
        if (level === 1 && !p.primary_school_id)
            return false;
        if (level === 6 && !p.middle_school_id)
            return false;
        if (nineYearOnly && !p.is_nine_year)
            return false;
        if (withNotesOnly && !p.primary_notes && !p.middle_notes)
            return false;
        return true;
    });
}
export { MAX_COMPARE };
