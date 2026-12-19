import { api } from "@/lib/api";
import { getLookups } from "@/lib/npiApi";
import {
  accuracyResult,
  type AccuracyCheck, type AccuracyStage, type Part, type PrepItem, type Problem, type Project, type ProjectKpi, type StatusSymbol, type SymbolDef, type Task,
} from "@/lib/npi";

/** model card = list KPI + the prep symbol (worst milestone) from GET dashboard */
export type Model = ProjectKpi & { sym: StatusSymbol };
export interface PrepRow extends PrepItem { symbol: StatusSymbol }
export interface Drill { tasks: Task[]; parts: Part[]; prep: PrepRow[]; acc: AccuracyCheck[]; problems: Problem[]; imageOf: Record<number, number> }
export interface Base { models: Model[]; customers: { code: string; name: string; projects: number; avgSpttPct: number; late: number }[]; symbols: SymbolDef[]; depts: string[] }

// wire shapes (NPI-API.md, backend-2 Dashboard section)
interface WireP {
  projectId: number; projectName: string; customerCode: string; customerName: string; modelCode: string | null; status: Project["status"]; leaderUserId: string; startDate: string | null; endDate: string | null;
  targets: { spttPct: number; prepPn: number | null; accuracyNg: number };
  sptt: { stage: 1 | 2 | 3 | 4; active: number; accepted: number; pct: number }[];
  spttPct: number; tasksActive: number; tasksAccepted: number; late: number;
  prep: { parts: number; ready: number; milestones: { milestone: string; symbol: StatusSymbol }[] }; ngParts: number;
}
interface WireDash { customers: { customerCode: string; customerName: string; projects: WireP[] }[] }
interface WirePrep { parts: { npiPartId: number; milestones: { milestone: PrepItem["milestone"]; items: { prepItemId: number; itemKey: string; sortNo: number; planStart: string | null; planFinish: string | null; actualFinish: string | null; progress: PrepItem["progress"]; result: PrepItem["result"]; symbol: StatusSymbol }[] }[] }[] }
interface WireAcc { parts: { npiPartId: number; checks: { checkId: number; stage: AccuracyStage; planStart: string | null; planFinish: string | null; targetPct: number; actualPct: number | null; remark: string | null; dieValue: string | null; jigValue: string | null }[] }[] }
interface WireProblem { problemId: number; area: Problem["area"]; npiPartId: number | null; taskId: number | null; prepItemId: number | null; title: string; action: string | null; ownerUserId: string | null; ownerName: string | null; dueDate: string | null; status: Problem["status"]; isTopIssue: boolean }
interface WireFile { fileID: number; npiPartID: number | null; checkID: number | null; kind: string }

const toProblem = (p: WireProblem, id: number): Problem => ({ problemID: p.problemId, projectID: id, npiPartID: p.npiPartId, taskID: p.taskId, prepItemID: p.prepItemId, area: p.area, title: p.title, action: p.action, ownerUserID: p.ownerUserId, ownerName: p.ownerName, dueDate: p.dueDate, status: p.status, isTopIssue: p.isTopIssue });
export async function loadProblems(id: number): Promise<Problem[]> {
  return (await api<WireProblem[]>(`/npi/projects/${id}/problems`)).map(p => toProblem(p, id));
}

/** first part image of a project (file id) for its card; null = none. Cached per project. */
const CARD_IMG = new Map<number, Promise<number | null>>();
export function loadCardImage(id: number): Promise<number | null> {
  let p = CARD_IMG.get(id);
  if (!p) {
    p = Promise.all([api<unknown>(`/npi/projects/${id}/parts`).then(r => camel<Part[]>(r)), api<WireFile[]>(`/npi/projects/${id}/files`)])
      .then(([parts, files]) => {
        const imgs = files.filter(f => f.kind === "IMAGE" && f.npiPartID != null && f.checkID == null);
        const first = [...parts].filter(x => x.imageFileName).sort((a, b) => a.sortNo - b.sortNo).map(x => imgs.find(f => f.npiPartID === x.npiPartID)).find(Boolean) ?? imgs[0];
        return first?.fileID ?? null;
      })
      .catch(() => { CARD_IMG.delete(id); return null; });
    CARD_IMG.set(id, p);
  }
  return p;
}

const ORDER: AccuracyStage[] = ["CV", "SKK", "1A", "MPT", "QCS"];
const WORST: StatusSymbol[] = ["DELAY", "AT_RISK", "NOT_STARTED", "ON_TIME", "COMPLETED"];
const worst = (l: StatusSymbol[]) => (l.length ? l.reduce((a, b) => (WORST.indexOf(b) < WORST.indexOf(a) ? b : a)) : "NOT_STARTED");
// API may send PascalCase keys (parts list per NPI-API.md): fold the first letter so one shape works
const camel = <T>(o: unknown): T => (Array.isArray(o) ? o.map(camel) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k[0].toLowerCase() + k.slice(1), v])) : o) as T;

/** latest stage with an actual value decides OK / NG; none = waiting */
export function partAccuracy(checks: AccuracyCheck[]): "PASS" | "NG" | "WAITING" {
  const done = checks.filter(c => c.actualPct != null).sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
  return done.length ? accuracyResult(done[done.length - 1]) : "WAITING";
}

export async function loadBase(): Promise<Base> {
  // lookups are module-cached (lib/npiApi); the dashboard already carries every project field the cards need
  const [dash, lk] = await Promise.all([api<WireDash>("/npi/dashboard"), getLookups()]);
  const userName = new Map(lk.users.map(u => [u.userID, u.fullName]));
  const models: Model[] = [];
  for (const c of dash.customers) for (const w of c.projects) {
    models.push({
      project: {
        projectID: w.projectId, projectName: w.projectName, description: null, projectType: "NEW_MODEL", customerCode: w.customerCode, customerName: w.customerName, modelCode: w.modelCode,
        leaderUserID: w.leaderUserId, leaderName: userName.get(w.leaderUserId) ?? w.leaderUserId, memberNames: [], memberUserIDs: [], startDate: w.startDate, endDate: w.endDate, status: w.status,
        targetSpttPct: w.targets.spttPct, targetPrepPn: w.targets.prepPn, targetAccuracyNg: w.targets.accuracyNg, imageFileName: null, spttPct: w.spttPct, updatedAt: "", updatedBy: null, updatedByName: null,
      },
      stages: w.sptt.map(s => ({ stage: s.stage, total: s.active, accepted: s.accepted, pct: s.pct, late: 0 })),
      tasksTotal: w.tasksActive, tasksAccepted: w.tasksAccepted, late: w.late, onTime: 0, notStarted: 0,
      prepPnDone: w.prep.ready, prepPnTotal: w.prep.parts, accuracyOk: 0, accuracyNg: w.ngParts, accuracyWaiting: 0,
      sym: worst(w.prep.milestones.map(m => m.symbol)),
    });
  }
  const customers = dash.customers.map(c => {
    const m = models.filter(x => x.project.customerCode === c.customerCode);
    return { code: c.customerCode, name: c.customerName, projects: m.length, avgSpttPct: m.length ? Math.round(m.reduce((a, x) => a + x.project.spttPct, 0) / m.length * 10) / 10 : 0, late: m.reduce((a, x) => a + x.late, 0) };
  });
  return { models, customers, symbols: lk.symbols, depts: lk.depts };
}

/** drill of one model: dept x stage counts, due lists and the status donut are computed client-side from `tasks` */
export async function loadDrill(id: number): Promise<Drill> {
  const [tasks, parts, prep, acc, problems, files] = await Promise.all([
    api<Task[]>(`/npi/projects/${id}/tasks`),
    api<unknown>(`/npi/projects/${id}/parts`).then(r => camel<Part[]>(r)),
    api<WirePrep>(`/npi/projects/${id}/prep`),
    api<WireAcc>(`/npi/projects/${id}/accuracy`),
    api<WireProblem[]>(`/npi/projects/${id}/problems`),
    api<WireFile[]>(`/npi/projects/${id}/files`),
  ]);
  const imageOf: Record<number, number> = {};
  for (const f of files) if (f.kind === "IMAGE" && f.npiPartID != null && f.checkID == null && !(f.npiPartID in imageOf)) imageOf[f.npiPartID] = f.fileID;
  return {
    tasks, parts, imageOf,
    prep: prep.parts.flatMap(p => p.milestones.flatMap(m => m.items.map(i => ({ prepItemID: i.prepItemId, npiPartID: p.npiPartId, milestone: m.milestone, itemKey: i.itemKey, sortNo: i.sortNo, planStart: i.planStart, planFinish: i.planFinish, actualFinish: i.actualFinish, progress: i.progress, result: i.result, symbol: i.symbol })))),
    acc: acc.parts.flatMap(p => p.checks.map(c => ({ checkID: c.checkId, npiPartID: p.npiPartId, stage: c.stage, planStart: c.planStart, planFinish: c.planFinish, targetPct: c.targetPct, actualPct: c.actualPct, dieValue: c.dieValue, jigValue: c.jigValue, remark: c.remark, imageFileName: null, modelFileName: null }))),
    problems: problems.map(p => toProblem(p, id)),
  };
}
