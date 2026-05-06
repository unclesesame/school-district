export interface MasterFeatureProps {
  address_id: number;
  address: string;
  township: string;
  primary_school_id: number | null;
  primary_school: string | null;
  primary_community: string | null;
  primary_notes: string | null;
  middle_school_id: number | null;
  middle_school: string | null;
  middle_community: string | null;
  middle_notes: string | null;
  is_nine_year: boolean;
  name_conflict: boolean;
}

export interface MasterFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] }; // [lng, lat]
  properties: MasterFeatureProps;
}

export interface MasterCollection {
  type: "FeatureCollection";
  features: MasterFeature[];
}

export interface SchoolBrief {
  id: number;
  name: string;
  level: 1 | 6;
  township?: string | null;
}

export interface AddressDetail {
  id: number;
  address: string;
  township: string | null;
  lat: number | null;
  lng: number | null;
  primary_school: SchoolBrief | null;
  primary_community_name: string | null;
  primary_notes: string | null;
  middle_school: SchoolBrief | null;
  middle_community_name: string | null;
  middle_notes: string | null;
  is_nine_year: boolean;
  name_conflict: boolean;
}

export interface SchoolDetail {
  id: number;
  name: string;
  level: 1 | 6;
  township: string | null;
  address_count: number;
  townships: Record<string, number>;
  is_nine_year: boolean;
  notes_samples: string[];
}

export interface PoiItem {
  id: string;
  name: string;
  address: string | null;
  type: string;
  distance: number | null;
  lng: number | null;
  lat: number | null;
}

export interface PoiResponse {
  address_id: number;
  radius: number;
  pois: { subway?: PoiItem[]; bus?: PoiItem[] };
}

export type Filters = {
  townships: Set<string>;
  level: 1 | 6 | null; // null = both
  nineYearOnly: boolean;
  withNotesOnly: boolean;
};

export interface ZoneAddressProps {
  kind: "address";
  address_id: number;
  address: string;
  township: string | null;
}

export interface ZoneBoundaryProps {
  kind: "boundary";
  school_id: number;
  school_name: string;
  level: 1 | 6;
  address_count: number;
  approximate: boolean;
  disclaimer: string;
}

export type ZoneFeature =
  | {
      type: "Feature";
      geometry: { type: "Point"; coordinates: [number, number] };
      properties: ZoneAddressProps;
    }
  | {
      type: "Feature";
      geometry: { type: "Polygon"; coordinates: number[][][] };
      properties: ZoneBoundaryProps;
    };

export interface ZonesCollection {
  type: "FeatureCollection";
  features: ZoneFeature[];
  school: { id: number; name: string; level: 1 | 6 };
  address_count: number;
  has_boundary: boolean;
}

export interface CompareResponse {
  items: AddressDetail[];
}

/**
 * Snapshot of UI state that round-trips through /api/share/encode|decode. Sets
 * are serialized as plain string[] for JSON safety.
 */
export interface SharedState {
  selectedAddressId?: number | null;
  selectedSchoolId?: number | null;
  compareIds?: number[];
  filters?: {
    townships: string[];
    level: 1 | 6 | null;
    nineYearOnly: boolean;
    withNotesOnly: boolean;
  };
}
