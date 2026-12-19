// NPI (SPTT) - shared types, constants and pure helpers. Owner: frontend-1. Others add types by asking the lead.
// Shapes follow PLAN-npi.md sections 2/3/4 (camelCase JSON). Align to NPI-API.md when it lands.

/** one switch: true = typed fixtures from npi.mock.ts, false = real /api/npi */
export const NPI_USE_MOCK = false;

// ---------- enums ----------
export type ProjectType = "NEW_MODEL" | "EOP_CHANGE";
export type ProjectStatus = "PLANNING" | "IN_PROGRESS" | "COMPLETED";
export type TaskStatus = "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "ACCEPTED" | "REJECTED";
export type Progress = 0 | 25 | 50 | 75 | 100;
export type HistoryAction = "SUBMIT" | "ACCEPT" | "REJECT" | "REOPEN";
export type PartType = "PIPE" | "BKT" | "OTHER";
export type Milestone = "TOOLING" | "CV" | "SKK" | "1A" | "MPT" | "QCS" | "SOP";
export type ToolingKey = "DIE" | "JIG" | "CF" | "LAYOUT" | "MAT";
export type AccuracyStage = "CV" | "SKK" | "1A" | "MPT" | "QCS";
export type ProblemArea = "SPTT" | "PREP" | "ACCURACY";
export type ProblemStatus = "WAITING" | "IN_PROGRESS" | "COMPLETED";
export type FileKind = "EVIDENCE" | "EXAM" | "IMAGE" | "MODEL";
export type StatusSymbol = "NOT_STARTED" | "ON_TIME" | "AT_RISK" | "DELAY" | "COMPLETED";
export type SymbolShape = "CIRCLE" | "TRIANGLE" | "SQUARE" | "DIAMOND" | "CROSS" | "PILL";
export type Eva = "GREEN" | "RED" | "NONE";

// ---------- entities ----------
export interface Project {
  projectID: number;
  projectName: string;
  description: string | null;
  projectType: ProjectType;
  customerCode: string;
  customerName: string;
  modelCode: string | null;
  leaderUserID: string;
  leaderName: string;
  memberUserIDs: string[];
  memberNames: string[];
  startDate: string | null; // yyyy-MM-dd
  endDate: string | null;
  status: ProjectStatus;
  targetSpttPct: number;
  targetPrepPn: number | null;
  targetAccuracyNg: number;
  imageFileName: string | null;
  spttPct: number; // ACCEPTED / active tasks, 0-100
  updatedAt: string;
  updatedBy: string | null;
  updatedByName: string | null;
}

export interface Task {
  taskID: number;
  projectID: number;
  templateID: number | null;
  stage: 1 | 2 | 3 | 4;
  sectionName: string;
  sortNo: number;
  taskTitle: string;
  depts: string; // comma codes "PE,ENG"
  npiPartID: number | null;
  startDate: string | null;
  finishDate: string | null;
  reviseDate: string | null;
  responseUserID: string | null;
  responseName: string | null;
  progress: Progress;
  status: TaskStatus;
  revisionNo: number;
  evidenceCount: number;
  examCount: number;
  lastStatusAt: string | null;
  lastStatusBy: string | null;
  lastStatusByName: string | null;
  lastRemark?: string | null; // newest history remark (reject reason)
  submittedBy: string | null; // user who sent the current revision (no self-approval)
  firstSubmitAt: string | null;
  ver: string; // rowversion, base64
}

export interface TaskHistory {
  historyID: number;
  taskID: number;
  revisionNo: number;
  action: HistoryAction;
  remark: string | null;
  progress: Progress;
  byUserID: string;
  byName: string;
  at: string;
}

export interface Part {
  npiPartID: number;
  projectID: number;
  sortNo: number;
  partNo: string;
  partName: string | null;
  partType: PartType;
  partID: number | null;
  volumePerMonth: number | null;
  imageFileName: string | null;
  modelFileName: string | null;
}

export interface PrepItem {
  prepItemID: number;
  npiPartID: number;
  milestone: Milestone;
  itemKey: string; // TOOLING: DIE|JIG|CF|LAYOUT|MAT; others PLAN|COCHECK|DELIVERY|AUDIT
  sortNo: number;
  planStart: string | null;
  planFinish: string | null;
  actualFinish: string | null;
  progress: Progress;
  result: "PASS" | "NOT_PASS" | null;
  // round 2: Excel heading of the item (from NPI.PrepHeadings)
  label?: string;
  groupName?: string;
  hasResult?: boolean;
  symbols?: HeadingSymbol[];
}

/** per-heading symbol override (missing code = global symbol) */
export interface HeadingSymbol { code: StatusSymbol; shape: SymbolShape; color: string }
/** GET/PUT setup/tooling row; headingId 0 = new */
export interface ToolingHeading {
  headingId: number;
  milestone: Milestone;
  itemKey: string;
  groupName: string;
  label: string;
  sortNo: number;
  hasResult: boolean;
  headColor: string | null;
  isActive: boolean;
  symbols: HeadingSymbol[];
}
/** GET sign/results: my sent tasks decided in the last days */
export interface SignResult {
  taskId: number;
  projectId: number;
  projectName: string;
  stage: number;
  taskTitle: string;
  action: "ACCEPT" | "REJECT";
  remark: string | null;
  byName: string;
  at: string;
}

export interface AccuracyCheck {
  checkID: number;
  npiPartID: number;
  stage: AccuracyStage;
  planStart: string | null;
  planFinish: string | null;
  targetPct: number;
  actualPct: number | null;
  dieValue: string | null; // free text 1/2/3/N/A (decision 4)
  jigValue: string | null;
  remark: string | null;
  imageFileName: string | null;
  modelFileName: string | null;
}

export interface Problem {
  problemID: number;
  projectID: number;
  npiPartID: number | null;
  taskID: number | null;
  prepItemID: number | null;
  area: ProblemArea;
  title: string;
  action: string | null;
  ownerUserID: string | null;
  ownerName: string | null;
  dueDate: string | null;
  status: ProblemStatus;
  isTopIssue: boolean;
}

export interface NpiFile {
  fileID: number;
  projectID: number;
  taskID: number | null;
  npiPartID: number | null;
  problemID: number | null;
  checkID: number | null;
  kind: FileKind;
  revisionNo: number;
  fileName: string;
  sizeBytes: number;
  uploadedBy?: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface SymbolDef {
  code: StatusSymbol;
  label: string;
  labelTh: string;
  shape: SymbolShape;
  color: string; // #rrggbb
  sortNo: number;
  atRiskDays: number | null;
}

// ---------- lookups ----------
export interface CustomerOpt { code: string; name: string }
export interface UserOpt { userID: string; fullName: string; position: string | null; department?: string | null; section?: string | null; division?: string | null }
export interface Lookups {
  customers: CustomerOpt[];
  users: UserOpt[];
  /** LEADER candidates: Product Engineering & Die dept, position = head and above (decision 6) */
  leaders: UserOpt[];
  /** RESPONSE pool (SETUP > RESPONSE POOL), same shape + division */
  responders: UserOpt[];
  positions: string[];
  depts: string[];
  symbols: SymbolDef[];
}

export interface NewProjectBody {
  // optional targets default server side (95 / null / 0)
  targetSpttPct?: number;
  targetPrepPn?: number | null;
  targetAccuracyNg?: number;
  projectName: string;
  description: string;
  projectType: ProjectType;
  customerCode: string;
  modelCode: string;
  leaderUserID: string;
  memberUserIDs: string[];
  startDate: string | null;
  endDate: string | null;
}

/** GET projects/{id} */
export interface ProjectDetail { kpi: ProjectKpi; can: { view: boolean; add: boolean; edit: boolean; approve: boolean; admin: boolean; delete?: boolean } }

// ---------- dashboard / review shapes ----------
export interface StageStat { stage: 1 | 2 | 3 | 4; total: number; accepted: number; pct: number; late: number }
export interface ProjectKpi {
  project: Project;
  stages: StageStat[];
  tasksTotal: number;
  tasksAccepted: number;
  onTime: number;
  late: number;
  atRisk?: number; // real API always sends it
  notStarted: number;
  prepPnDone: number;
  prepPnTotal: number;
  accuracyOk: number;
  accuracyNg: number;
  accuracyWaiting: number;
}
export interface DashboardCustomer { code: string; name: string; projects: number; avgSpttPct: number; late: number }
export interface Dashboard { customers: DashboardCustomer[]; models: ProjectKpi[]; topIssues: Problem[] }
export interface ReviewItem {
  task: Task; // task.submittedBy = id of the sender
  projectName: string;
  customerCode?: string;
  customerName: string;
  submittedByName: string;
  submittedAt: string;
}

// ---------- constants ----------
export const STAGES: { n: 1 | 2 | 3 | 4; label: string; sub: string }[] = [
  { n: 1, label: "SPTT#1 FEASIBILITY STUDY", sub: "ศึกษาความเป็นไปได้" },
  { n: 2, label: "SPTT#2 TOOLING & EQUIPMENT", sub: "แม่พิมพ์ / อุปกรณ์" },
  { n: 3, label: "SPTT#3 QUALITY ASSURANCE", sub: "การประกันคุณภาพ" },
  { n: 4, label: "SPTT#4 CAPACITY & OPERATION", sub: "กำลังการผลิต / การปฏิบัติงาน" },
];

export const DEPTS = ["RD", "MKT", "PE", "DIE", "ENG", "PRESS", "QC", "QA", "PD", "ASSY", "PC", "MT"] as const;
export const MILESTONES: Milestone[] = ["TOOLING", "CV", "SKK", "1A", "MPT", "QCS", "SOP"];
export const ACCURACY_STAGES: AccuracyStage[] = ["CV", "SKK", "1A", "MPT", "QCS"];
export const TOOLING_ITEMS: { key: ToolingKey; label: string }[] = [
  { key: "DIE", label: "DIE" },
  { key: "JIG", label: "JIG" },
  { key: "CF", label: "C/F" },
  { key: "LAYOUT", label: "LINE LAYOUT" },
  { key: "MAT", label: "MATERIAL" },
];
/** global symbol defaults (นนท์ 2026-12-19: the sister SPTT dashboard legend, thin black outline) */
export const DEFAULT_SYMBOLS: SymbolDef[] = [
  { code: "NOT_STARTED", label: "NOT STARTED", labelTh: "ยังไม่เริ่ม", shape: "PILL", color: "#D9D9D9", sortNo: 1, atRiskDays: null },
  { code: "ON_TIME", label: "COMPLETED ON PLAN", labelTh: "ตรงแผน", shape: "CIRCLE", color: "#92D050", sortNo: 2, atRiskDays: null },
  { code: "AT_RISK", label: "AT RISK", labelTh: "เสี่ยง", shape: "TRIANGLE", color: "#FFFF00", sortNo: 3, atRiskDays: 7 },
  { code: "DELAY", label: "COMPLETED DELAYED", labelTh: "ล่าช้า", shape: "CIRCLE", color: "#FF0000", sortNo: 4, atRiskDays: null },
  { code: "COMPLETED", label: "COMPLETED", labelTh: "เสร็จแล้ว", shape: "CIRCLE", color: "#92D050", sortNo: 5, atRiskDays: null },
];
export const PROGRESS_STEPS: Progress[] = [0, 25, 50, 75, 100];

export const TASK_STATUS_LABEL: Record<TaskStatus, { en: string; th: string }> = {
  NOT_STARTED: { en: "NOT STARTED", th: "ยังไม่เริ่ม" },
  IN_PROGRESS: { en: "IN PROGRESS", th: "กำลังดำเนินการ" },
  SUBMITTED: { en: "SUBMITTED", th: "ส่งตรวจแล้ว" },
  ACCEPTED: { en: "ACCEPTED", th: "อนุมัติแล้ว" },
  REJECTED: { en: "REJECTED", th: "ส่งกลับแก้ไข" },
};
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, { en: string; th: string }> = {
  PLANNING: { en: "PLANNING", th: "วางแผนงาน" },
  IN_PROGRESS: { en: "IN PROGRESS", th: "กำลังดำเนินการ" },
  COMPLETED: { en: "COMPLETED", th: "เสร็จสิ้น" },
};
export const PROJECT_TYPE_LABEL: Record<ProjectType, string> = { NEW_MODEL: "NEW MODEL", EOP_CHANGE: "EOP / CHANGE" };
export const SYMBOL_LABEL: Record<StatusSymbol, { en: string; th: string }> = {
  NOT_STARTED: { en: "NOT STARTED", th: "ยังไม่เริ่ม" },
  ON_TIME: { en: "ON TIME", th: "ตรงเวลา" },
  AT_RISK: { en: "AT RISK", th: "เสี่ยง" },
  DELAY: { en: "DELAY", th: "ล่าช้า" },
  COMPLETED: { en: "COMPLETED", th: "เสร็จแล้ว" },
};
export const PROBLEM_STATUS_LABEL: Record<ProblemStatus, { en: string; th: string }> = {
  WAITING: { en: "WAITING", th: "รอดำเนินการ" },
  IN_PROGRESS: { en: "IN PROGRESS", th: "กำลังแก้ไข" },
  COMPLETED: { en: "COMPLETED", th: "แก้ไขแล้ว" },
};

// ---------- pure helpers ----------
const day = (d: string | Date) => {
  if (typeof d === "string") return new Date(d.slice(0, 10) + "T00:00:00");
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const DAY_MS = 86_400_000;

/** stage % = ACCEPTED / active tasks (R9), rounded to 1 decimal; 0 when no tasks */
export function stagePct(tasks: Pick<Task, "stage" | "status">[], stage: number): number {
  const t = tasks.filter(x => x.stage === stage);
  if (!t.length) return 0;
  return Math.round((t.filter(x => x.status === "ACCEPTED").length / t.length) * 1000) / 10;
}

/** whole-project SPTT % over all tasks */
export function spttPct(tasks: Pick<Task, "status">[]): number {
  if (!tasks.length) return 0;
  return Math.round((tasks.filter(x => x.status === "ACCEPTED").length / tasks.length) * 1000) / 10;
}

/** R7 EVA: green = ACCEPTED, red = REJECTED, none otherwise */
export function evaOf(status: TaskStatus): Eva {
  return status === "ACCEPTED" ? "GREEN" : status === "REJECTED" ? "RED" : "NONE";
}

/** R7 LATE: not ACCEPTED and today > (reviseDate ?? finishDate) */
export function isLate(t: Pick<Task, "status" | "finishDate" | "reviseDate">, today: Date = new Date()): boolean {
  const due = t.reviseDate ?? t.finishDate;
  if (!due || t.status === "ACCEPTED") return false;
  return day(today).getTime() > day(due).getTime();
}

/** R9 prep symbol of one item: COMPLETED > DELAY > AT_RISK > ON_TIME > NOT_STARTED */
export function prepSymbol(i: Pick<PrepItem, "planFinish" | "actualFinish" | "result" | "progress">, atRiskDays = 7, today: Date = new Date()): StatusSymbol {
  if (i.actualFinish || i.result === "PASS") return "COMPLETED";
  if (i.planFinish) {
    const left = Math.round((day(i.planFinish).getTime() - day(today).getTime()) / DAY_MS);
    if (left < 0) return "DELAY";
    if (left <= atRiskDays) return "AT_RISK";
  }
  return i.progress > 0 ? "ON_TIME" : "NOT_STARTED";
}

const WORST: StatusSymbol[] = ["DELAY", "AT_RISK", "NOT_STARTED", "ON_TIME", "COMPLETED"];
/** milestone symbol = worst of its items */
export function worstSymbol(list: StatusSymbol[]): StatusSymbol {
  if (!list.length) return "NOT_STARTED";
  return list.reduce((a, b) => (WORST.indexOf(b) < WORST.indexOf(a) ? b : a));
}

/** accuracy result is derived: actual >= target = PASS, null = WAITING */
export function accuracyResult(c: Pick<AccuracyCheck, "actualPct" | "targetPct">): "PASS" | "NG" | "WAITING" {
  if (c.actualPct == null) return "WAITING";
  return c.actualPct >= c.targetPct ? "PASS" : "NG";
}

/** group projects by customer, keeps customer code order */
export function groupByCustomer<T extends { customerCode: string; customerName: string }>(rows: T[]) {
  const m = new Map<string, { code: string; name: string; rows: T[] }>();
  for (const r of rows) {
    const g = m.get(r.customerCode) ?? { code: r.customerCode, name: r.customerName, rows: [] };
    g.rows.push(r);
    m.set(r.customerCode, g);
  }
  return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
}
