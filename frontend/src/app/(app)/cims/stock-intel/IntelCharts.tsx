"use client";

import { motion, useReducedMotion } from "framer-motion";
import { DUR, EASE } from "@/lib/motion";
import { fmtN } from "@/lib/stockIntel";

// 📊 small SVG / div charts for STOCK INTELLIGENCE (the repo has no chart lib). Every mark: title tooltip + aria-label, clickable when onPick is given.
//    Bars grow with scaleX (transform only) and initial={false}, so a live reload never replays the entrance.

export type BarItem = {
  key: string;
  label: string;
  value: number;
  color: string;
};

export function BarList({
  items,
  onPick,
  active,
  empty = "ไม่มีข้อมูล",
}: {
  items: BarItem[];
  onPick?: (k: string) => void;
  active?: string | null;
  empty?: string;
}) {
  const reduce = useReducedMotion();
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length || items.every((i) => i.value === 0))
    return (
      <div className="py-8 text-center text-sm font-semibold text-ink-soft">
        {empty}
      </div>
    );
  return (
    <ul className="grid gap-1.5">
      {items.map((i) => (
        <li key={i.key}>
          <button
            type="button"
            disabled={!onPick}
            onClick={() => onPick?.(i.key)}
            title={`${i.label}: ${fmtN(i.value)}`}
            aria-label={`${i.label} ${fmtN(i.value)}`}
            className={`grid w-full grid-cols-[minmax(80px,32%)_1fr_auto] items-center gap-2 rounded-lg px-2 py-1 text-left text-xs font-bold transition-colors ${onPick ? "hover:bg-surface-2" : ""} ${active === i.key ? "bg-surface-2 ring-1 ring-accent" : ""}`}
          >
            <span className="truncate text-ink">{i.label}</span>
            <span className="h-3 overflow-hidden rounded-full bg-surface-2">
              <motion.span
                initial={false}
                animate={{ scaleX: i.value / max }}
                transition={{ duration: reduce ? 0 : DUR.card, ease: EASE }}
                className="block h-full origin-left rounded-full"
                style={{ background: i.color }}
              />
            </span>
            <span className="min-w-8 text-right tabular-nums text-ink-soft">
              {fmtN(i.value)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export type StackRow = {
  key: string;
  label: string;
  segs: { key: string; label: string; value: number; color: string }[];
};

export function StackBars({
  rows,
  onPick,
  active,
}: {
  rows: StackRow[];
  onPick?: (row: string, seg: string) => void;
  active?: { row: string | null; seg: string | null };
}) {
  if (!rows.length)
    return (
      <div className="py-8 text-center text-sm font-semibold text-ink-soft">
        ไม่มีข้อมูล
      </div>
    );
  return (
    <ul className="grid gap-2">
      {rows.map((r) => {
        const total = r.segs.reduce((a, s) => a + s.value, 0);
        return (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(70px,26%)_1fr_auto] items-center gap-2 text-xs font-bold"
          >
            <span className="truncate text-ink" title={r.label}>
              {r.label}
            </span>
            <span className="flex h-5 gap-0.5 overflow-hidden rounded-md bg-surface-2">
              {r.segs
                .filter((s) => s.value > 0)
                .map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => onPick?.(r.key, s.key)}
                    title={`${r.label} · ${s.label}: ${fmtN(s.value)} (${total ? Math.round((s.value / total) * 100) : 0}%)`}
                    aria-label={`${r.label} ${s.label} ${fmtN(s.value)}`}
                    className={`h-full min-w-1 transition-[filter,opacity] duration-200 hover:brightness-110 ${active && active.row === r.key && active.seg === s.key ? "ring-2 ring-inset ring-white" : ""}`}
                    style={{ flexGrow: s.value, background: s.color }}
                  />
                ))}
            </span>
            <span className="min-w-10 text-right tabular-nums text-ink-soft">
              {fmtN(total)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function Legend({
  items,
}: {
  items: { label: string; color: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-ink-soft">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-sm"
            style={{ background: i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function Donut({
  slices,
  onPick,
  active,
}: {
  slices: { key: string; label: string; value: number; color: string }[];
  onPick?: (k: string) => void;
  active?: string | null;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total)
    return (
      <div className="py-8 text-center text-sm font-semibold text-ink-soft">
        ไม่มีข้อมูล
      </div>
    );
  const R = 42;
  const C = 2 * Math.PI * R;
  const arcs = slices
    .filter((s) => s.value > 0)
    .reduce<{ s: (typeof slices)[number]; len: number; off: number }[]>(
      (a, s) => [
        ...a,
        {
          s,
          len: (s.value / total) * C,
          off: a.length ? a[a.length - 1].off + a[a.length - 1].len : 0,
        },
      ],
      [],
    );
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <div className="relative size-40">
        <svg
          viewBox="0 0 120 120"
          className="size-full -rotate-90"
          role="img"
          aria-label="สัดส่วนสถานะ"
        >
          {arcs.map(({ s, len, off }) => (
            <circle
              key={s.key}
              cx="60"
              cy="60"
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth={active === s.key ? 20 : 16}
              strokeDasharray={`${Math.max(0, len - 2)} ${C}`}
              strokeDashoffset={-off}
              className={`${onPick ? "cursor-pointer" : ""} transition-[stroke-width] duration-200`}
              onClick={() => onPick?.(s.key)}
            >
              <title>{`${s.label}: ${fmtN(s.value)} (${Math.round((s.value / total) * 100)}%)`}</title>
            </circle>
          ))}
        </svg>
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-lg font-extrabold text-ink">
          {fmtN(total)}
        </span>
      </div>
      <ul className="grid gap-1 text-xs font-bold">
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => onPick?.(s.key)}
              disabled={!onPick}
              className="inline-flex items-center gap-2 rounded px-1 hover:bg-surface-2"
            >
              <span
                className="size-2.5 rounded-sm"
                style={{ background: s.color }}
              />
              <span className="text-ink">{s.label}</span>
              <span className="tabular-nums text-ink-soft">
                {fmtN(s.value)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// grouped vertical bars per month (tooltip only: parts carry no month, so a month mark cannot filter the table)
export function MonthBars({
  months,
  series,
  empty = "ไม่มีข้อมูล",
}: {
  months: string[];
  series: { name: string; color: string; values: number[] }[];
  empty?: string;
}) {
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  if (!months.length || max === 0)
    return (
      <div className="py-8 text-center text-sm font-semibold text-ink-soft">
        {empty}
      </div>
    );
  const H = 120;
  const W = Math.max(240, months.length * 64);
  const gw = W / months.length;
  const bw = Math.min(18, (gw - 14) / series.length);
  return (
    <div className="grid gap-2">
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
      <svg
        viewBox={`0 0 ${W} ${H + 22}`}
        className="h-44 w-full"
        role="img"
        aria-label={series.map((s) => s.name).join(" / ")}
      >
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line)" />
        {months.map((m, mi) => (
          <g key={m}>
            {series.map((s, si) => {
              const h = (s.values[mi] / max) * (H - 8);
              const x =
                mi * gw +
                (gw - bw * series.length - 2 * (series.length - 1)) / 2 +
                si * (bw + 2);
              return (
                <rect
                  key={s.name}
                  x={x}
                  y={H - h}
                  width={bw}
                  height={Math.max(h, 0)}
                  rx={4}
                  fill={s.color}
                  className="transition-[filter] duration-200 hover:brightness-110"
                >
                  <title>{`${m} · ${s.name}: ${fmtN(s.values[mi])}`}</title>
                </rect>
              );
            })}
            <text
              x={mi * gw + gw / 2}
              y={H + 15}
              textAnchor="middle"
              className="fill-ink-soft text-[10px] font-bold"
            >
              {m}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
