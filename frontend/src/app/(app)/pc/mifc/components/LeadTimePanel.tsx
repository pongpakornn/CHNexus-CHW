"use client";
import { X } from "lucide-react";
import { computeLeadTime, fmt } from "../lib/leadtime";
import type { MifcNode } from "../lib/types";

export function LeadTimePanel({ nodes, minutesPerDay, onClose }: { nodes: MifcNode[]; minutesPerDay: number; onClose: () => void }) {
  const lt = computeLeadTime(nodes, minutesPerDay);
  const rows: { label: string; get: (c: (typeof lt.columns)[number]) => string; total: string; strong?: boolean }[] = [
    { label: "SHIFT OPERATION", get: (c) => c.shift || "-", total: "" },
    { label: "WORKING TIME", get: (c) => c.workingTimeText || "-", total: "" },
    { label: "INFORMATION LT (MIN)", get: (c) => fmt(c.infoLT), total: fmt(lt.totalInfo) },
    { label: "PROCESS LT (MIN)", get: (c) => fmt(c.processLT), total: fmt(lt.totalProcess) },
    { label: "STOCK LT (MIN)", get: (c) => fmt(c.stockLT), total: fmt(lt.totalStock) },
    { label: "TOTAL LT (MIN)", get: (c) => fmt(c.totalLT), total: fmt(lt.total), strong: true },
  ];

  return (
    <div className="sheet-up absolute inset-x-2 bottom-2 z-20 max-h-[45%] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl sm:inset-x-4">
      <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-2">
        <p className="text-sm font-bold text-gray-900">Lead Time Summary</p>
        <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
          รวม {fmt(lt.total)} นาที ≈ {fmt(lt.totalDays)} วัน ({minutesPerDay} นาที/วัน)
        </span>
        <span className="hidden rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 sm:inline">
          Process / Total = {fmt(lt.valueAddedRatio * 100, 1)}%
        </span>
        <button onClick={onClose} className="ml-auto rounded p-1 text-gray-400 hover:bg-gray-100" aria-label="ปิด">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="thin-scroll max-h-[calc(45dvh-44px)] overflow-auto">
        {lt.columns.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">
            ยังไม่มีกระบวนการที่นับ Lead Time — เลือกสัญลักษณ์ Process แล้วกรอก Lead Time ในแผงคุณสมบัติ
          </p>
        ) : (
          <table className="w-full min-w-max border-collapse text-xs">
            <thead>
              <tr className="bg-primary text-white">
                <th className="sticky left-0 bg-primary px-3 py-2 text-left">ITEM</th>
                {lt.columns.map((c) => (
                  <th key={c.nodeId} className="px-3 py-2 text-center whitespace-nowrap">{c.label}</th>
                ))}
                <th className="bg-accent px-3 py-2 text-center">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className={r.strong ? "bg-amber-50 font-bold" : "odd:bg-gray-50"}>
                  <td className="sticky left-0 bg-inherit px-3 py-1.5 font-semibold whitespace-nowrap text-gray-700">{r.label}</td>
                  {lt.columns.map((c) => (
                    <td key={c.nodeId} className="px-3 py-1.5 text-center whitespace-nowrap">{r.get(c)}</td>
                  ))}
                  <td className="px-3 py-1.5 text-center font-bold whitespace-nowrap">{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
