import { api } from "@/lib/api";
import { getLookups } from "@/lib/npiApi";
import type { SymbolDef } from "@/lib/npi";
import type { PoolData, PoolItem } from "./poolRule";

export type TemplateRow = { templateID: number; stage: 1 | 2 | 3 | 4; sectionName: string; sortNo: number; taskTitle: string; depts: string; isActive: boolean };

export const loadTemplate = () => api<TemplateRow[]>("/npi/setup/template");
export const saveTemplate = (rows: TemplateRow[]) => api("/npi/setup/template", { method: "PUT", body: rows.map((r) => (r.templateID < 0 ? { ...r, templateID: 0 } : r)) });
export const loadSymbols = () => api<SymbolDef[]>("/npi/setup/symbols");
export const saveSymbols = (rows: SymbolDef[]) => api("/npi/setup/symbols", { method: "PUT", body: rows });
export const loadPool = () => api<PoolData>("/npi/setup/response-pool");
export const savePool = (items: PoolItem[]) => api<PoolData>("/npi/setup/response-pool", { method: "PUT", body: { items } }).then((d) => { void getLookups(true).catch(() => undefined); return d; }); // responders cache is stale now
