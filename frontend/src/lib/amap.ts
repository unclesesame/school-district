import AMapLoader from "@amap/amap-jsapi-loader";

const KEY = (import.meta.env.VITE_AMAP_KEY_WEB as string | undefined) || "";
const SECURITY_CODE = (import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined) || "";

if (!KEY) {
  // Surface this loud and early so devs don't chase silent map failures.
  // eslint-disable-next-line no-console
  console.error("VITE_AMAP_KEY_WEB is empty — set it in frontend/.env or via docker-compose env.");
}

if (SECURITY_CODE && typeof window !== "undefined") {
  // AMap JS API 2.0 needs the jscode set on window before the loader fires.
  // Required when the key has 'jscode 校验' enabled in the AMap console.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any)._AMapSecurityConfig = { securityJsCode: SECURITY_CODE };
}

let amapPromise: Promise<typeof AMap> | null = null;

export function loadAMap(): Promise<typeof AMap> {
  if (!amapPromise) {
    amapPromise = AMapLoader.load({
      key: KEY,
      version: "2.0",
      plugins: ["AMap.Scale", "AMap.ToolBar", "AMap.MarkerCluster", "AMap.MouseTool"],
    });
  }
  return amapPromise;
}
