import type { ReactNode } from "react";

// 📋 Pallet Master list look, shared by the MASTER DATA lists: white filter bar + chips + a table box that scrolls inside the screen
//   phones: no inner scroll (the cards scroll with the page)
export const TABLE_BOX = "overflow-auto rounded-2xl border border-line/60 bg-surface shadow-sm md:max-h-[calc(100dvh-330px)] md:min-h-[320px]";

export const FilterBar = ({ children }: { children: ReactNode }) => (
  <div className="relative z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-[#e2e4f0] bg-surface px-4 py-3 shadow-[0_1px_2px_rgb(20_25_60/0.04),0_12px_30px_-24px_rgb(40_45_110/0.28)]">{children}</div>
);

export const FilterChip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold uppercase tracking-wide transition active:scale-95 ${on ? "border-[#2563eb] bg-[#2563eb] text-white" : "border-[#e2e4f0] bg-surface hover:bg-surface-2"}`}
  >
    {children}
  </button>
);
