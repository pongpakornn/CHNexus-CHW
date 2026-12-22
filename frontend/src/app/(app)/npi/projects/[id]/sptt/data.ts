import { api, upload, ApiError } from "@/lib/api";
import { getLookups } from "@/lib/npiApi";
import type { FileKind, NpiFile, Part, Project, Task, TaskHistory, UserOpt } from "@/lib/npi";

export type Who = { id: string; name: string };
export type SpttData = { project: Project; tasks: Task[]; parts: Part[]; users: UserOpt[] };
export type TaskPatch = Partial<Pick<Task, "startDate" | "finishDate" | "reviseDate" | "responseUserID" | "progress" | "npiPartID">>;

// parts come with PascalCase keys from SQL (NPI-API.md): lower-case the first letter
const camel = <T>(o: Record<string, unknown>): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k[0].toLowerCase() + k.slice(1), v])) as T;

/** full load (open / RELOAD): project, parts, users; lookups are module-cached in npiApi */
export async function loadSptt(projectId: number): Promise<SpttData> {
  const [head, tasks, parts, lk] = await Promise.all([
    api<{ kpi: { project: Project } }>(`/npi/projects/${projectId}`),
    loadTasks(projectId),
    api<Record<string, unknown>[]>(`/npi/projects/${projectId}/parts`),
    getLookups(),
  ]);
  return { project: head.kpi.project, tasks, parts: parts.map(p => camel<Part>(p)), users: lk.users };
}

/** live events reload only the tasks */
export const loadTasks = (projectId: number) => api<Task[]>(`/npi/projects/${projectId}/tasks`);

/** PUT is a full replace: send every editable field, changed one overridden. 409 = ver changed (caller shows RELOAD) */
export const saveTask = (t: Task, p: TaskPatch) =>
  api<Task>(`/npi/tasks/${t.taskID}`, {
    method: "PUT",
    body: { ver: t.ver, startDate: t.startDate, finishDate: t.finishDate, reviseDate: t.reviseDate, responseUserID: t.responseUserID, progress: t.progress, npiPartID: t.npiPartID, ...p },
  });

export const actTask = (t: Task, act: "send" | "accept" | "reject" | "reopen", remark?: string) =>
  api<Task>(`/npi/tasks/${t.taskID}/${act}`, { method: "POST", body: { ver: t.ver, remark } });

export const loadHistory = (taskId: number) => api<TaskHistory[]>(`/npi/tasks/${taskId}/history`);
export const loadFiles = (t: Task) => api<NpiFile[]>(`/npi/projects/${t.projectID}/files`, { query: { taskId: t.taskID } });
const reread = (taskId: number) => api<Task>(`/npi/tasks/${taskId}`);

/** counts / status change server side, so the fresh Task is re-read */
export async function uploadFile(t: Task, kind: FileKind, file: File): Promise<Task> {
  await upload("/npi/files", file, { projectId: String(t.projectID), taskId: String(t.taskID), kind });
  return reread(t.taskID);
}

export async function removeFile(t: Task, f: NpiFile): Promise<Task> {
  await api(`/npi/files/${f.fileID}`, { method: "DELETE" });
  return reread(t.taskID);
}

/** download as blob (X-Frame-Options DENY, so no iframe) */
export async function openFile(f: NpiFile): Promise<void> {
  const r = await fetch(`/api/npi/files/${f.fileID}?download=1`, { credentials: "same-origin" });
  if (!r.ok) throw new ApiError(r.status, "เปิดไฟล์ไม่สำเร็จ");
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url; a.download = f.fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
