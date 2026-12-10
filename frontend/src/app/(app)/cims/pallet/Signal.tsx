"use client";

import { sig } from "./types";

// Status lamp + glyph + label (colour is never the only cue). Same look as PalletTable, shared by PALLET MASTER and the CHECK PALLET scanner.
export function Lamp({ status, size = 22 }: { status: string; size?: number }) {
  const s = sig(status);
  return <span className="lamp" style={{ width: size, height: size, "--c": s.color } as React.CSSProperties} role="img" aria-label={s.label} title={s.label}><i /></span>;
}

export function Signal({ status }: { status: string }) {
  const s = sig(status);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-extrabold" style={{ color: s.color }}>
      <Lamp status={status} />
      <span aria-hidden>{s.glyph}</span>
      {s.label}
    </span>
  );
}

// Server times have 7-digit fractions and no zone: slice the string, never new Date()
export const dtDate = (s?: string | null) => (s ? s.slice(0, 10) : "-");
export const dtTime = (s?: string | null) => (s ? s.slice(11, 19) : "-");
export const dtBoth = (s?: string | null) => (s ? `${s.slice(0, 10)} ${s.slice(11, 16)}` : "-");

export const ACTION_TH: Record<string, string> = { IN: "รับเข้า", OUT: "ส่งออก", REPAIR: "ส่งซ่อม", REGISTER: "ลงทะเบียน" };
