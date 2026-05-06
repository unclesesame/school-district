import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef } from "react";
import { loadAMap } from "../lib/amap";
import { useStore, filterFeatures } from "../store";
const PUDONG_CENTER = [121.544379, 31.221517];
export function MapView() {
    const ref = useRef(null);
    const mapRef = useRef(null);
    const clusterRef = useRef(null);
    const highlightRef = useRef(null);
    const polygonRef = useRef(null);
    const compareMarkersRef = useRef([]);
    const master = useStore((s) => s.master);
    const filters = useStore((s) => s.filters);
    const selectedAddressId = useStore((s) => s.selectedAddressId);
    const selectedSchoolId = useStore((s) => s.selectedSchoolId);
    const schoolZones = useStore((s) => s.schoolZones);
    const compareIds = useStore((s) => s.compareIds);
    const compareMode = useStore((s) => s.compareMode);
    const selectAddress = useStore((s) => s.selectAddress);
    // init map once
    useEffect(() => {
        let alive = true;
        loadAMap().then((AMap) => {
            if (!alive || !ref.current)
                return;
            const map = new AMap.Map(ref.current, {
                zoom: 11,
                center: PUDONG_CENTER,
                viewMode: "2D",
            });
            map.addControl(new AMap.Scale());
            map.addControl(new AMap.ToolBar({ position: "RB" }));
            mapRef.current = map;
            // Force a resize pass once layout is stable
            requestAnimationFrame(() => map.getSize() && map.setFitView(undefined, true, [40, 40, 40, 40]));
        });
        return () => {
            alive = false;
            mapRef.current?.destroy();
            mapRef.current = null;
        };
    }, []);
    // (re)render clusters whenever data or filters change
    useEffect(() => {
        if (!mapRef.current || !master)
            return;
        const map = mapRef.current;
        loadAMap().then((AMap) => {
            const visible = filterFeatures(useStore.getState());
            const points = visible.map((f) => ({
                lnglat: f.geometry.coordinates,
                id: f.properties.address_id,
                props: f.properties,
            }));
            if (clusterRef.current) {
                clusterRef.current.setMap(null);
                clusterRef.current = null;
            }
            // @ts-expect-error MarkerCluster typing not in @types
            const cluster = new AMap.MarkerCluster(map, points, {
                gridSize: 60,
                renderClusterMarker: (ctx) => {
                    const c = ctx.count;
                    const size = c < 10 ? 28 : c < 100 ? 36 : c < 1000 ? 44 : 52;
                    const html = `<div style="
              width:${size}px;height:${size}px;line-height:${size}px;border-radius:50%;
              background:rgba(37,99,235,0.85);color:#fff;text-align:center;
              font-weight:600;font-size:12px;box-shadow:0 1px 3px rgba(0,0,0,.25)">${c}</div>`;
                    ctx.marker.setContent(html);
                    ctx.marker.setOffset(new AMap.Pixel(-size / 2, -size / 2));
                },
                renderMarker: (ctx) => {
                    const data = ctx.data[0];
                    const conflict = data.props?.name_conflict;
                    const dot = `<div style="
              width:10px;height:10px;border-radius:50%;
              background:${conflict ? "#f59e0b" : "#10b981"};
              border:2px solid #fff;box-shadow:0 1px 2px rgba(0,0,0,.3)"></div>`;
                    ctx.marker.setContent(dot);
                    ctx.marker.setOffset(new AMap.Pixel(-7, -7));
                    ctx.marker.on("click", () => {
                        selectAddress(data.id);
                    });
                },
            });
            clusterRef.current = cluster;
            if (visible.length && visible.length < master.features.length) {
                const bounds = new AMap.Bounds(visible.reduce((b, f) => [Math.min(b[0], f.geometry.coordinates[0]), Math.min(b[1], f.geometry.coordinates[1])], [180, 90]), visible.reduce((b, f) => [Math.max(b[0], f.geometry.coordinates[0]), Math.max(b[1], f.geometry.coordinates[1])], [-180, -90]));
                map.setBounds(bounds, false, [40, 40, 40, 40]);
            }
        });
    }, [master, filters, selectAddress]);
    // highlight selected address
    useEffect(() => {
        if (!mapRef.current || !master)
            return;
        loadAMap().then((AMap) => {
            const map = mapRef.current;
            if (highlightRef.current) {
                highlightRef.current.setMap(null);
                highlightRef.current = null;
            }
            if (selectedAddressId === null)
                return;
            const f = master.features.find((x) => x.properties.address_id === selectedAddressId);
            if (!f)
                return;
            const m = new AMap.Marker({
                position: f.geometry.coordinates,
                offset: new AMap.Pixel(-10, -10),
                content: `<div style="
            width:20px;height:20px;border-radius:50%;
            background:#dc2626;border:3px solid #fff;
            box-shadow:0 0 0 2px rgba(220,38,38,.4);"></div>`,
                zIndex: 200,
            });
            m.setMap(map);
            highlightRef.current = m;
            map.setZoomAndCenter(16, f.geometry.coordinates);
        });
    }, [selectedAddressId, master]);
    // highlight all addresses for a selected school
    useEffect(() => {
        if (!mapRef.current || !master || selectedSchoolId === null)
            return;
        loadAMap().then((AMap) => {
            const map = mapRef.current;
            const matches = master.features.filter((f) => f.properties.primary_school_id === selectedSchoolId ||
                f.properties.middle_school_id === selectedSchoolId);
            if (matches.length === 0)
                return;
            const positions = matches.map((f) => f.geometry.coordinates);
            const bounds = new AMap.Bounds(positions.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1])], [180, 90]), positions.reduce((b, p) => [Math.max(b[0], p[0]), Math.max(b[1], p[1])], [-180, -90]));
            map.setBounds(bounds, false, [80, 80, 80, 80]);
        });
    }, [selectedSchoolId, master]);
    // F10: render approximate school-zone polygon
    useEffect(() => {
        if (!mapRef.current)
            return;
        loadAMap().then((AMap) => {
            const map = mapRef.current;
            // tear down previous polygon regardless
            if (polygonRef.current) {
                polygonRef.current.setMap(null);
                polygonRef.current = null;
            }
            if (!schoolZones || !schoolZones.has_boundary)
                return;
            const boundaryFeature = schoolZones.features.find((f) => f.properties.kind === "boundary");
            if (!boundaryFeature || boundaryFeature.geometry.type !== "Polygon")
                return;
            const outerRing = boundaryFeature.geometry.coordinates[0];
            const polygon = new AMap.Polygon({
                path: outerRing,
                strokeColor: "#7c3aed",
                strokeWeight: 2,
                strokeOpacity: 0.7,
                strokeStyle: "dashed",
                fillColor: "#a78bfa",
                fillOpacity: 0.18,
                zIndex: 50,
                bubble: true,
            });
            polygon.setMap(map);
            polygonRef.current = polygon;
        });
    }, [schoolZones]);
    // F8: highlight compare points distinctly when compare mode is active
    useEffect(() => {
        if (!mapRef.current || !master)
            return;
        loadAMap().then((AMap) => {
            const map = mapRef.current;
            // Tear down any previous compare markers.
            for (const m of compareMarkersRef.current)
                m.setMap(null);
            compareMarkersRef.current = [];
            if (!compareMode || compareIds.length === 0)
                return;
            const features = master.features.filter((f) => compareIds.includes(f.properties.address_id));
            const positions = [];
            features.forEach((f, i) => {
                const pos = f.geometry.coordinates;
                positions.push(pos);
                const m = new AMap.Marker({
                    position: pos,
                    offset: new AMap.Pixel(-12, -12),
                    content: `<div style="
              width:24px;height:24px;border-radius:50%;
              background:#2563eb;color:#fff;font-size:12px;font-weight:700;
              line-height:24px;text-align:center;border:2px solid #fff;
              box-shadow:0 0 0 2px rgba(37,99,235,.35);">${i + 1}</div>`,
                    zIndex: 220,
                });
                m.setMap(map);
                compareMarkersRef.current.push(m);
            });
            if (positions.length >= 2) {
                const bounds = new AMap.Bounds(positions.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1])], [180, 90]), positions.reduce((b, p) => [Math.max(b[0], p[0]), Math.max(b[1], p[1])], [-180, -90]));
                map.setBounds(bounds, false, [100, 100, 100, 100]);
            }
            else if (positions.length === 1) {
                map.setZoomAndCenter(15, positions[0]);
            }
        });
    }, [compareMode, compareIds, master]);
    return _jsx("div", { ref: ref, className: "amap-container" });
}
