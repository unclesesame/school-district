import { useStore } from "../store";
import { AddressDetailView } from "./AddressDetail";
import { SchoolDetailView } from "./SchoolDetail";
import { FilterPanel } from "./FilterPanel";
import { ComparePanel } from "./ComparePanel";

export function SidePanel() {
  const open = useStore((s) => s.panelOpen);
  const setOpen = useStore((s) => s.setPanelOpen);
  const selectedAddressId = useStore((s) => s.selectedAddressId);
  const selectedSchoolId = useStore((s) => s.selectedSchoolId);
  const compareMode = useStore((s) => s.compareMode);

  let title = "筛选";
  let body: React.ReactNode = <FilterPanel />;
  if (compareMode) {
    title = "地段对比";
    body = <ComparePanel />;
  } else if (selectedAddressId !== null) {
    title = "地段详情";
    body = <AddressDetailView />;
  } else if (selectedSchoolId !== null) {
    title = "学校详情";
    body = <SchoolDetailView />;
  }

  return (
    <>
      {/* Desktop side panel */}
      <aside className="hidden sm:block w-96 border-l border-slate-200 bg-white overflow-y-auto">
        <div className="p-3 flex items-center justify-between border-b border-slate-200">
          <h2 className="font-semibold text-slate-800">{title}</h2>
          <button
            className="text-xs text-slate-500 hover:text-slate-800"
            onClick={() => {
              const s = useStore.getState();
              if (compareMode) s.exitCompareMode();
              s.selectAddress(null);
              s.selectSchool(null);
              s.resetFilters();
            }}
          >
            清除
          </button>
        </div>
        <div className="p-3">{body}</div>
      </aside>

      {/* Mobile floating button + bottom sheet */}
      <button
        className="sm:hidden fixed bottom-4 right-4 z-30 rounded-full bg-blue-600 text-white shadow-lg w-14 h-14 text-xs"
        onClick={() => setOpen(!open)}
      >
        {open ? "收起" : "详情"}
      </button>
      {open && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 shadow-xl rounded-t-xl max-h-[70vh] overflow-y-auto">
          <div className="px-4 pt-3 pb-1 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800 text-sm">{title}</h2>
            <button className="text-xs text-slate-500" onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div className="px-4 pb-4">{body}</div>
        </div>
      )}
    </>
  );
}
