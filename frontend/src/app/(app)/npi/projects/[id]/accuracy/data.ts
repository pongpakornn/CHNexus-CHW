import { api } from "@/lib/api";

export type CheckFile = { fileId: number; kind: "IMAGE" | "MODEL"; fileName: string };
export type Check = {
  checkId: number; stage: "CV" | "SKK" | "1A" | "MPT" | "QCS"; planStart: string | null; planFinish: string | null;
  targetPct: number; actualPct: number | null; result: "PASS" | "NOT_PASS" | null; remark: string | null;
  dieValue: string | null; jigValue: string | null; files: CheckFile[] | null;
};
export type AccPart = { npiPartId: number; partNo: string; partName: string | null; isNg: boolean; checks: Check[] };
export type AccuracyPatch = Pick<Check, "planStart" | "planFinish" | "targetPct" | "actualPct" | "remark" | "dieValue" | "jigValue">;

export const loadAccuracy = (projectId: number) => api<{ parts: AccPart[] }>(`/npi/projects/${projectId}/accuracy`).then((d) => d.parts);
export const saveAccuracy = (projectId: number, checkId: number, p: AccuracyPatch) => api(`/npi/projects/${projectId}/accuracy/${checkId}`, { method: "PUT", body: p });
/** newest file of a kind = highest fileId (do not rely on server order) */
export const newest = (c: Check, kind: CheckFile["kind"]) => (c.files ?? []).filter((x) => x.kind === kind).reduce<CheckFile | undefined>((a, x) => (!a || x.fileId > a.fileId ? x : a), undefined);
