import type { PartRow, Tab } from "@/lib/stockIntel";
import { COLS, cellText } from "./PartTable";

const PER_PAGE = 24;
export const PDF_MAX_ROWS = 600;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const p2 = (n: number) => String(n).padStart(2, "0");

// PDF = the filtered rows. Rendered as HTML -> JPEG per A4 page (jsPDF's built-in fonts have no Thai glyphs; same approach as MinReportSheet)
export async function exportPdf(tab: Tab, title: string, filters: string, rows: PartRow[]) {
  const [{ jsPDF }, { toJpeg }] = await Promise.all([import("jspdf"), import("html-to-image")]);
  const cols = COLS[tab];
  const list = rows.slice(0, PDF_MAX_ROWS);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const t = new Date();
  const now = `${p2(t.getDate())}-${p2(t.getMonth() + 1)}-${t.getFullYear()} ${p2(t.getHours())}:${p2(t.getMinutes())}`;
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;";
  document.body.appendChild(host);
  try {
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
    for (let i = 0; i < pages; i++) {
      const body = list.slice(i * PER_PAGE, (i + 1) * PER_PAGE).map((r) => `<tr>${cols.map((c) => `<td style="padding:4px 6px;border-bottom:1px solid #ddd;${c.num ? "text-align:right" : ""}">${esc(cellText(c, r))}</td>`).join("")}</tr>`).join("");
      host.innerHTML = `<div style="width:1123px;height:794px;box-sizing:border-box;padding:28px 32px;background:#fff;color:#1a1c1e;font:600 12px system-ui,'Noto Sans Thai',sans-serif">
        <div style="font-size:20px;font-weight:800;color:#49454f">${esc(title)}</div>
        <div style="margin:2px 0 10px;color:#5f5b66">${esc(filters)} · ${list.length}${rows.length > list.length ? "/" + rows.length : ""} รายการ · ${now} · หน้า ${i + 1}/${pages}</div>
        <table style="width:100%;border-collapse:collapse"><thead><tr>${cols.map((c) => `<th style="padding:5px 6px;background:#49454f;color:#fff;text-align:${c.num ? "right" : "left"};font-size:11px">${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
      const img = await toJpeg(host.firstElementChild as HTMLElement, { quality: 0.92, pixelRatio: 2, backgroundColor: "#ffffff" });
      if (i > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(img, "JPEG", 0, 0, 297, 210);
    }
    pdf.save(`STOCK-INTEL_${tab}_${t.getFullYear()}${p2(t.getMonth() + 1)}${p2(t.getDate())}_${p2(t.getHours())}${p2(t.getMinutes())}.pdf`);
  } finally {
    host.remove();
  }
  return { rows: list.length, cut: rows.length > list.length };
}
