import Fuse from "fuse.js";
import { pinyin } from "pinyin-pro";
import type { MasterFeature } from "../types";

export type SearchEntity =
  | { kind: "address"; id: number; name: string; sub: string; lng: number; lat: number; pinyinFull: string; pinyinFirst: string }
  | { kind: "school"; id: number; name: string; sub: string; level: 1 | 6; pinyinFull: string; pinyinFirst: string };

export interface SearchHit {
  entity: SearchEntity;
  score: number;
}

function makePinyin(text: string): { full: string; first: string } {
  if (!text) return { full: "", first: "" };
  const full = pinyin(text, { toneType: "none", type: "string" });
  const first = pinyin(text, { pattern: "first", toneType: "none", type: "string" }).replace(/\s+/g, "");
  return { full, first };
}

/** Build a deduplicated index of addresses + schools from the master GeoJSON. */
export function buildIndex(features: MasterFeature[]) {
  const entities: SearchEntity[] = [];
  const seenSchools = new Set<string>(); // dedupe by `${level}:${id}`

  for (const f of features) {
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;

    const addrName = p.primary_community || p.middle_community || p.address;
    const addrText = `${p.address} ${p.primary_community || ""} ${p.middle_community || ""}`;
    const addrPy = makePinyin(addrText);
    entities.push({
      kind: "address",
      id: p.address_id,
      name: addrName,
      sub: `${p.township} · ${p.address}`,
      lng,
      lat,
      pinyinFull: addrPy.full,
      pinyinFirst: addrPy.first,
    });

    if (p.primary_school_id && !seenSchools.has(`1:${p.primary_school_id}`)) {
      seenSchools.add(`1:${p.primary_school_id}`);
      const py = makePinyin(p.primary_school || "");
      entities.push({
        kind: "school",
        id: p.primary_school_id,
        name: p.primary_school!,
        sub: `${p.township} · 小学`,
        level: 1,
        pinyinFull: py.full,
        pinyinFirst: py.first,
      });
    }
    if (p.middle_school_id && !seenSchools.has(`6:${p.middle_school_id}`)) {
      seenSchools.add(`6:${p.middle_school_id}`);
      const py = makePinyin(p.middle_school || "");
      entities.push({
        kind: "school",
        id: p.middle_school_id,
        name: p.middle_school!,
        sub: `${p.township} · 初中`,
        level: 6,
        pinyinFull: py.full,
        pinyinFirst: py.first,
      });
    }
  }

  const fuse = new Fuse(entities, {
    keys: [
      { name: "name", weight: 0.6 },
      { name: "sub", weight: 0.1 },
      { name: "pinyinFull", weight: 0.2 },
      { name: "pinyinFirst", weight: 0.1 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
    minMatchCharLength: 1,
    includeScore: true,
  });

  return {
    fuse,
    size: entities.length,
    search(q: string, limit = 20): SearchHit[] {
      if (!q.trim()) return [];
      return fuse
        .search(q, { limit })
        .map((r) => ({ entity: r.item, score: r.score ?? 0 }));
    },
  };
}
