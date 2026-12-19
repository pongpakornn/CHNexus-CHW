import { api } from "@/lib/api";
import type { SymbolDef } from "@/lib/npi";

export type TemplateRow = { templateID: number; stage: 1 | 2 | 3 | 4; sectionName: string; sortNo: number; taskTitle: string; depts: string; isActive: boolean };

export const loadTemplate = () => api<TemplateRow[]>("/npi/setup/template");
export const saveTemplate = (rows: TemplateRow[]) => api("/npi/setup/template", { method: "PUT", body: rows.map((r) => (r.templateID < 0 ? { ...r, templateID: 0 } : r)) });
export const loadSymbols = () => api<SymbolDef[]>("/npi/setup/symbols");
export const saveSymbols = (rows: SymbolDef[]) => api("/npi/setup/symbols", { method: "PUT", body: rows });
