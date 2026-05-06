import type {
  AddressDetail,
  CompareResponse,
  MasterCollection,
  PoiResponse,
  SchoolDetail,
  SharedState,
  ZonesCollection,
} from "../types";

const BASE = "/api";

async function get<T>(path: string): Promise<T> {
  const r = await fetch(BASE + path);
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    throw new Error(`${r.status} ${path}: ${text || r.statusText}`);
  }
  return (await r.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    throw new Error(`${r.status} ${path}: ${text || r.statusText}`);
  }
  return (await r.json()) as T;
}

export const api = {
  health: () => get<{ status: string; db: boolean; redis: boolean }>("/health"),
  master: () => get<MasterCollection>("/master.geojson"),
  townships: () => get<{ name: string; address_count: number }[]>("/townships"),
  address: (id: number) => get<AddressDetail>(`/addresses/${id}`),
  school: (id: number) => get<SchoolDetail>(`/schools/${id}`),
  zones: (id: number) => get<ZonesCollection>(`/schools/${id}/zones.geojson`),
  poi: (id: number, radius = 1000, types = "subway,bus") =>
    get<PoiResponse>(`/poi/${id}?radius=${radius}&types=${types}`),
  compare: (ids: number[]) => get<CompareResponse>(`/compare?ids=${ids.join(",")}`),
  shareEncode: (state: SharedState) =>
    post<{ token: string }>("/share/encode", { state }),
  shareDecode: (token: string) =>
    get<{ token: string; state: SharedState }>(`/share/decode/${token}`),
};
