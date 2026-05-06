/** Minimal ambient typing for AMap JS API 2.0. We use only a small subset. */
declare namespace AMap {
  class Map {
    constructor(container: HTMLElement | string, opts?: any);
    addControl(c: any): void;
    destroy(): void;
    getSize(): unknown;
    setFitView(...args: any[]): void;
    setBounds(b: Bounds, immediately?: boolean, padding?: number[]): void;
    setZoomAndCenter(zoom: number, center: [number, number]): void;
  }
  class Marker {
    constructor(opts: any);
    setMap(m: Map | null): void;
    setContent(c: string): void;
    setOffset(p: Pixel): void;
    on(ev: string, cb: (e: any) => void): void;
  }
  class Polygon {
    constructor(opts: any);
    setMap(m: Map | null): void;
    setPath(path: any): void;
    getBounds(): Bounds;
  }
  class Bounds {
    constructor(southWest: [number, number], northEast: [number, number]);
  }
  class Pixel {
    constructor(x: number, y: number);
  }
  class Scale {}
  class ToolBar {
    constructor(opts?: any);
  }
}
declare const AMap: {
  Map: typeof AMap.Map;
  Marker: typeof AMap.Marker;
  Polygon: typeof AMap.Polygon;
  Bounds: typeof AMap.Bounds;
  Pixel: typeof AMap.Pixel;
  Scale: typeof AMap.Scale;
  ToolBar: typeof AMap.ToolBar;
  MarkerCluster?: any;
};

declare module "@amap/amap-jsapi-loader" {
  const AMapLoader: { load(opts: { key: string; version: string; plugins?: string[] }): Promise<typeof AMap> };
  export default AMapLoader;
}
