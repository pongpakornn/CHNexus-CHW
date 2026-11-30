import { api } from "@/lib/api";
import type { ChartDetail, ChartHistoryItem, ChartInput, ChartSummary } from "./types";

export { ApiError } from "@/lib/api";

// MIFC charts API (repo lib/api.ts shapes) on the CHR-Nexus API: /api/mifc/charts · user = login cookie
const B = "/mifc/charts";

export const mifcApi = {
  listCharts: (query: { search?: string; status?: string; chartType?: string } = {}) => api<ChartSummary[]>(B, { query }),
  getChart: (id: number) => api<ChartDetail>(`${B}/${id}`),
  createChart: (input: ChartInput) => api<ChartDetail>(B, { method: "POST", body: input }),
  updateChart: (id: number, input: ChartInput & { version: number }) => api<ChartDetail>(`${B}/${id}`, { method: "PUT", body: input }),
  saveFlow: (id: number, flowJson: string, version: number) => api<ChartDetail>(`${B}/${id}/flow`, { method: "PUT", body: { flowJson, version } }),
  deleteChart: (id: number) => api<void>(`${B}/${id}`, { method: "DELETE" }),
  history: (id: number) => api<ChartHistoryItem[]>(`${B}/${id}/history`),
};

/** 409 = someone saved a newer version first */
export const CONFLICT_MSG = "มีผู้อื่นบันทึกแผนผังนี้ก่อนหน้า (เวอร์ชันไม่ตรงกัน) กรุณาโหลดเวอร์ชันล่าสุดหรือบันทึกทับ";
