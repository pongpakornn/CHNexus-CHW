import { computeLeadTime, fmt } from "./leadtime";
import type { ChartDetail, MifcNode } from "./types";
import { COMPANY_SHORT } from "@/lib/edition";

const FONT = `"Noto Sans Thai", "Leelawadee UI", Tahoma, "Segoe UI", sans-serif`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/**
 * Composes an A3-landscape page (header like the Excel MIFC form, the flow picture and
 * the lead-time table) on a canvas and saves it as PDF. Text is drawn by the browser so
 * Thai renders correctly without embedding fonts in the PDF.
 */
export async function exportFlowPdf(opts: {
  chart: ChartDetail;
  flowPng: string;
  nodes: MifcNode[];
  minutesPerDay: number;
  userName: string;
}) {
  const { chart, flowPng, nodes, minutesPerDay, userName } = opts;
  const W = 3508; // A3 landscape @ 300dpi-ish ratio 420x297
  const H = 2480;
  const M = 70;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 4;
  ctx.strokeRect(M, M, W - 2 * M, H - 2 * M);

  // ---- header ----
  const headH = 230;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(M, M + headH);
  ctx.lineTo(W - M, M + headH);
  ctx.stroke();

  ctx.fillStyle = "#e53935";
  ctx.beginPath();
  ctx.roundRect(M + 30, M + 30, 110, 110, 18);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `800 58px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CH", M + 85, M + 87);

  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = `800 62px ${FONT}`;
  ctx.fillText(`MATERIAL & INFORMATION FLOW CHART (${chart.chartType})`, M + 170, M + 70);
  ctx.font = `600 38px ${FONT}`;
  ctx.fillStyle = "#374151";
  const info = [
    chart.lineName ? `LINE : ${chart.lineName}` : "",
    chart.partNo ? `PART NO : ${chart.partNo}` : "",
    chart.partName ? `PART NAME : ${chart.partName}` : "",
  ]
    .filter(Boolean)
    .join("     ");
  ctx.fillText(fitText(ctx, `${chart.code} — ${chart.name}`, 1900), M + 170, M + 135);
  ctx.fillText(fitText(ctx, info, 1900), M + 170, M + 190);

  // approval boxes (ISSUED / REVIEWED / REVIEWED / APPROVED)
  const labels = ["ISSUED", "REVIEWED", "REVIEWED", "APPROVED"];
  const bw = 220;
  const bx = W - M - bw * labels.length;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#111827";
  labels.forEach((l, i) => {
    const x = bx + i * bw;
    ctx.strokeRect(x, M, bw, headH);
    ctx.beginPath();
    ctx.moveTo(x, M + 56);
    ctx.lineTo(x + bw, M + 56);
    ctx.stroke();
    ctx.fillStyle = "#111827";
    ctx.font = `700 30px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(l, x + bw / 2, M + 30);
    if (i === 0) {
      ctx.font = `600 28px ${FONT}`;
      ctx.fillText(fitText(ctx, userName || chart.updatedBy, bw - 20), x + bw / 2, M + 150);
      ctx.font = `500 24px ${FONT}`;
      ctx.fillStyle = "#6b7280";
      ctx.fillText(new Date().toLocaleDateString("th-TH-u-ca-gregory"), x + bw / 2, M + 200);
    }
  });
  ctx.textAlign = "left";

  // ---- lead time table (bottom) ----
  const lt = computeLeadTime(nodes, minutesPerDay);
  const rowH = 44;
  const tableRows = lt.columns.length ? 6 : 0;
  const tableH = tableRows ? rowH * (tableRows + 1) + 30 : 0;
  const footH = 60;

  // ---- flow picture ----
  const areaX = M + 30;
  const areaY = M + headH + 30;
  const areaW = W - 2 * M - 60;
  const areaH = H - M - footH - tableH - areaY - 20;
  const img = await loadImage(flowPng);
  const scale = Math.min(areaW / img.width, areaH / img.height);
  const iw = img.width * scale;
  const ih = img.height * scale;
  ctx.drawImage(img, areaX + (areaW - iw) / 2, areaY + (areaH - ih) / 2, iw, ih);

  if (tableRows) {
    const ty = H - M - footH - tableH + 10;
    const firstW = 420;
    const colW = Math.min(300, (W - 2 * M - 60 - firstW - 260) / lt.columns.length);
    const tx = M + 30;
    const rows: [string, (c: (typeof lt.columns)[number]) => string, string][] = [
      ["SHIFT OPERATION", (c) => c.shift || "-", ""],
      ["WORKING TIME", (c) => c.workingTimeText || "-", ""],
      ["INFORMATION LT (MIN)", (c) => fmt(c.infoLT), fmt(lt.totalInfo)],
      ["PROCESS LT (MIN)", (c) => fmt(c.processLT), fmt(lt.totalProcess)],
      ["STOCK LT (MIN)", (c) => fmt(c.stockLT), fmt(lt.totalStock)],
      ["TOTAL LT (MIN)", (c) => fmt(c.totalLT), `${fmt(lt.total)} (${fmt(lt.totalDays)} Day)`],
    ];
    ctx.lineWidth = 2;
    // header row
    ctx.fillStyle = "#1e1f23";
    ctx.fillRect(tx, ty, firstW + colW * lt.columns.length + 260, rowH);
    ctx.fillStyle = "#fff";
    ctx.font = `700 24px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText("ITEM", tx + 14, ty + rowH / 2);
    ctx.textAlign = "center";
    lt.columns.forEach((c, i) => ctx.fillText(fitText(ctx, c.label, colW - 12), tx + firstW + colW * i + colW / 2, ty + rowH / 2));
    ctx.fillStyle = "#e53935";
    ctx.fillRect(tx + firstW + colW * lt.columns.length, ty, 260, rowH);
    ctx.fillStyle = "#fff";
    ctx.fillText("TOTAL", tx + firstW + colW * lt.columns.length + 130, ty + rowH / 2);
    rows.forEach(([label, get, total], r) => {
      const y = ty + rowH * (r + 1);
      ctx.fillStyle = r === rows.length - 1 ? "#fef3c7" : r % 2 ? "#ffffff" : "#f8fafc";
      ctx.fillRect(tx, y, firstW + colW * lt.columns.length + 260, rowH);
      ctx.strokeStyle = "#d1d5db";
      ctx.strokeRect(tx, y, firstW + colW * lt.columns.length + 260, rowH);
      ctx.fillStyle = "#111827";
      ctx.font = `${r === rows.length - 1 ? 800 : 600} 23px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText(label, tx + 14, y + rowH / 2);
      ctx.textAlign = "center";
      lt.columns.forEach((c, i) => ctx.fillText(fitText(ctx, get(c), colW - 12), tx + firstW + colW * i + colW / 2, y + rowH / 2));
      ctx.font = `800 23px ${FONT}`;
      ctx.fillText(total, tx + firstW + colW * lt.columns.length + 130, y + rowH / 2);
    });
    ctx.textAlign = "left";
  }

  // ---- footer ----
  ctx.fillStyle = "#6b7280";
  ctx.font = `500 24px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.fillText(
    `${COMPANY_SHORT}-MIFC · ${chart.code} · v${chart.version} · แก้ไขล่าสุดโดย ${chart.updatedBy} · พิมพ์เมื่อ ${new Date().toLocaleString("th-TH-u-ca-gregory")}`,
    M + 30,
    H - M - footH / 2,
  );

  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a3", compress: true });
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 420, 297);
  pdf.setProperties({ title: `${chart.code} ${chart.name}`, subject: "Material & Information Flow Chart", creator: `${COMPANY_SHORT}-MIFC` });
  pdf.save(`${chart.code}.pdf`);
}
