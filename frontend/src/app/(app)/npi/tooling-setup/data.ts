import { api } from "@/lib/api";
import type { Milestone, StatusSymbol, SymbolShape } from "@/lib/npi";

export type HShape = SymbolShape;
export type HSymbol = { code: StatusSymbol; shape: HShape; color: string };
export type Heading = {
  headingId: number; milestone: Milestone; itemKey: string; groupName: string; label: string; sortNo: number;
  hasResult: boolean; headColor: string | null; isActive: boolean; symbols: HSymbol[] | null;
};

export const loadTooling = () => api<Heading[]>("/npi/setup/tooling");
// headingId < 0 = new row locally -> 0 for the API
export const saveTooling = (rows: Heading[]) => api("/npi/setup/tooling", { method: "PUT", body: rows.map((r) => ({ ...r, headingId: Math.max(0, r.headingId) })) });
