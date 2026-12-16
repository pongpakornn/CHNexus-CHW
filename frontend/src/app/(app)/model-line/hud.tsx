"use client";

import { useSyncExternalStore } from "react";
import type { Part } from "./engine";

// small HUD parts shared by the pages with the 3D plant (MODEL LINE · MASTER DATA › MODEL LINE)
export function useMedia(q: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(q);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(q).matches,
    () => false,
  );
}
export const PHONE = "(max-width: 767px)";
export const TABLET = "(min-width: 768px) and (max-width: 1279px)";

export const Icon = ({ d, className = "size-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);
export const I_RESET = "M3 12a9 9 0 1 0 3-6.7M3 4v5h5";
export const I_PLAY = "M7 5l12 7-12 7z";
export const I_X = "M6 6l12 12M18 6 6 18";
const I_BUILDING = "M4 21V5h10v16M14 10h6v11M2 21h20M7 9h1M10 9h1M7 13h1M10 13h1M7 17h1M10 17h1M17 14v.01M17 17v.01";
const I_COLUMN = "M5 4h14M5 20h14M8 4v16M16 4v16M12 4v16";
const I_WALL = "M3 21V7l9-4 9 4v14M3 12h18M9 21v-9M15 21v-9";
export const PARTS: { part: Part; th: string; d: string }[] = [
  { part: "walls", th: "กำแพงกั้นโรงงาน", d: I_WALL },
  { part: "columns", th: "เสาอาคาร", d: I_COLUMN },
  { part: "buildings", th: "ตึกและออฟฟิศ", d: I_BUILDING },
  { part: "cranes", th: "เครนและรางเครน", d: "M2 5h20v3H2zM15 8v6M15 14a2.5 2.5 0 1 1-2.5 2.5M12 8h6" },
];
