const BASE = "/api";
async function get(path) {
    const r = await fetch(BASE + path);
    if (!r.ok) {
        const text = await r.text().catch(() => "");
        throw new Error(`${r.status} ${path}: ${text || r.statusText}`);
    }
    return (await r.json());
}
async function post(path, body) {
    const r = await fetch(BASE + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!r.ok) {
        const text = await r.text().catch(() => "");
        throw new Error(`${r.status} ${path}: ${text || r.statusText}`);
    }
    return (await r.json());
}
export const api = {
    health: () => get("/health"),
    master: () => get("/master.geojson"),
    townships: () => get("/townships"),
    address: (id) => get(`/addresses/${id}`),
    school: (id) => get(`/schools/${id}`),
    zones: (id) => get(`/schools/${id}/zones.geojson`),
    poi: (id, radius = 1000, types = "subway,bus") => get(`/poi/${id}?radius=${radius}&types=${types}`),
    compare: (ids) => get(`/compare?ids=${ids.join(",")}`),
    shareEncode: (state) => post("/share/encode", { state }),
    shareDecode: (token) => get(`/share/decode/${token}`),
};
