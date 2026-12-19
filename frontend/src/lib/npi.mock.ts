// Typed fixtures for NPI screens until the API lands (switch: NPI_USE_MOCK in npi.ts). Delete in slice S10.
import { DEFAULT_SYMBOLS, type AccuracyCheck, type Lookups, type Part, type PrepItem, type Problem, type Project, type SymbolDef, type Task, type TaskHistory } from "./npi";

export const MOCK_SYMBOLS: SymbolDef[] = DEFAULT_SYMBOLS;

export const MOCK_LOOKUPS: Lookups = {
  customers: [{ code: "CHA", name: "CH Auto" }, { code: "TYM", name: "Toyota Motor" }],
  users: [
    { userID: "U001", fullName: "สมชาย ใจดี", position: "หัวหน้าแผนก" },
    { userID: "U002", fullName: "สมหญิง รักงาน", position: "หัวหน้าส่วน" },
    { userID: "U003", fullName: "วิชัย ช่างคิด", position: "วิศวกร" },
    { userID: "U004", fullName: "นภา แสงทอง", position: "เจ้าหน้าที่" },
  ],
  leaders: [
    { userID: "U001", fullName: "สมชาย ใจดี", position: "หัวหน้าแผนก" },
    { userID: "U002", fullName: "สมหญิง รักงาน", position: "หัวหน้าส่วน" },
  ],
  responders: [{ userID: "U001", fullName: "สมชาย ใจดี", position: "หัวหน้าแผนก" }],
  positions: ["หัวหน้าแผนก", "หัวหน้าส่วน"],
  depts: ["RD", "MKT", "PE", "DIE", "ENG", "PRESS", "QC", "QA", "PD", "ASSY", "PC", "MT"],
  symbols: MOCK_SYMBOLS,
};

const P = (o: Partial<Project> & Pick<Project, "projectID" | "projectName" | "customerCode" | "customerName">): Project => ({
  description: null, projectType: "NEW_MODEL", modelCode: null, leaderUserID: "U001", leaderName: "สมชาย ใจดี",
  memberUserIDs: ["U003", "U004"], memberNames: ["วิชัย ช่างคิด", "นภา แสงทอง"], startDate: "2026-10-01", endDate: "2027-03-31", status: "IN_PROGRESS",
  targetSpttPct: 95, targetPrepPn: 120, targetAccuracyNg: 0, imageFileName: null, spttPct: 0,
  updatedAt: "2026-12-17T09:30:00", updatedBy: "U001", updatedByName: "สมชาย ใจดี", ...o,
});

export const MOCK_PROJECTS: Project[] = [
  P({ projectID: 1, projectName: "Exhaust Pipe 640A", description: "ท่อไอเสียรุ่นใหม่ 640A", customerCode: "CHA", customerName: "CH Auto", modelCode: "640A", spttPct: 42.5 }),
  P({ projectID: 2, projectName: "Bracket 737D", customerCode: "CHA", customerName: "CH Auto", modelCode: "737D", projectType: "EOP_CHANGE", status: "PLANNING", spttPct: 0 }),
  P({ projectID: 3, projectName: "Radiator Pipe 900X", customerCode: "TYM", customerName: "Toyota Motor", modelCode: "900X", leaderUserID: "U002", leaderName: "สมหญิง รักงาน", status: "COMPLETED", spttPct: 100 }),
];

const T = (id: number, stage: Task["stage"], section: string, title: string, depts: string, o: Partial<Task> = {}): Task => ({
  taskID: id, projectID: 1, templateID: id, stage, sectionName: section, sortNo: id, taskTitle: title, depts, npiPartID: null,
  startDate: "2026-10-05", finishDate: "2026-12-30", reviseDate: null, responseUserID: "U001", responseName: "สมชาย ใจดี",
  progress: 0, status: "NOT_STARTED", revisionNo: 0, evidenceCount: 0, examCount: 0, lastStatusAt: null, lastStatusBy: null, lastStatusByName: null, submittedBy: null, firstSubmitAt: null,
  ver: "AAAAAAAAB9E=", ...o,
});
const S1 = "Feasibility production study";
const S2 = "Kick off and part preparation schedule";

export const MOCK_TASKS: Task[] = [
  T(1, 1, S1, "Simultaneous Engineering Study Request (SESR)", "PE,RD", { progress: 100, status: "ACCEPTED", evidenceCount: 2, examCount: 1, lastStatusAt: "2026-11-02T10:00:00", lastStatusByName: "สมชาย ใจดี" }),
  T(2, 1, S1, "Design Study Request (DSR)", "PE,RD", { progress: 100, status: "SUBMITTED", evidenceCount: 1, examCount: 1, lastStatusAt: "2026-12-10T14:20:00", lastStatusByName: "วิชัย ช่างคิด" }),
  T(3, 1, S1, "Simulation forming result", "RD", { progress: 50, status: "IN_PROGRESS", finishDate: "2026-12-10", evidenceCount: 1 }),
  T(4, 1, S1, "Accuracy data c/o model", "QC", { progress: 75, status: "REJECTED", revisionNo: 1, evidenceCount: 1, examCount: 1, lastStatusAt: "2026-12-12T09:00:00", lastStatusByName: "สมชาย ใจดี" }),
  T(5, 1, S2, "Part List & Master Schedule", "MKT", { progress: 100, status: "ACCEPTED", evidenceCount: 1, examCount: 1 }),
  T(6, 1, S2, "Tooling Progressive Report (TPR) [Die]", "DIE"),
  T(7, 1, S2, "Tooling Progressive Report (TPR) [Jig]", "ENG"),
  T(8, 2, "Tooling and Equipment / Fixtures", "Required Checking Fixture", "QC,ENG", { progress: 25, status: "IN_PROGRESS" }),
  T(9, 3, "Inspection planning", "Critical processes identified", "QA"),
  T(10, 4, "Employment and Training", "Work instruction ready", "PD,PRESS"),
];

export const MOCK_HISTORY: TaskHistory[] = [
  { historyID: 2, taskID: 4, revisionNo: 1, action: "REJECT", remark: "ข้อมูลความแม่นยำไม่ครบ ขอแนบผลวัดเพิ่ม", progress: 75, byUserID: "U001", byName: "สมชาย ใจดี", at: "2026-12-12T09:00:00" },
  { historyID: 1, taskID: 4, revisionNo: 0, action: "SUBMIT", remark: null, progress: 100, byUserID: "U003", byName: "วิชัย ช่างคิด", at: "2026-12-09T16:00:00" },
];

export const MOCK_PARTS: Part[] = [
  { npiPartID: 1, projectID: 1, sortNo: 1, partNo: "18210-640A-00", partName: "Front Pipe", partType: "PIPE", partID: null, volumePerMonth: 3000, imageFileName: null, modelFileName: null },
  { npiPartID: 2, projectID: 1, sortNo: 2, partNo: "18291-640A-00", partName: "Bracket Mounting", partType: "BKT", partID: null, volumePerMonth: 3000, imageFileName: null, modelFileName: null },
];

export const MOCK_PREP: PrepItem[] = [
  { prepItemID: 1, npiPartID: 1, milestone: "TOOLING", itemKey: "DIE", sortNo: 1, planStart: "2026-10-10", planFinish: "2026-12-10", actualFinish: null, progress: 75, result: null },
  { prepItemID: 2, npiPartID: 1, milestone: "TOOLING", itemKey: "JIG", sortNo: 2, planStart: "2026-10-10", planFinish: "2026-12-22", actualFinish: null, progress: 50, result: null },
  { prepItemID: 3, npiPartID: 1, milestone: "CV", itemKey: "PLAN", sortNo: 1, planStart: "2027-01-05", planFinish: "2027-01-30", actualFinish: null, progress: 0, result: null },
  { prepItemID: 4, npiPartID: 2, milestone: "TOOLING", itemKey: "DIE", sortNo: 1, planStart: "2026-10-10", planFinish: "2026-11-30", actualFinish: "2026-11-28", progress: 100, result: "PASS" },
];

export const MOCK_ACCURACY: AccuracyCheck[] = [
  { checkID: 1, npiPartID: 1, stage: "CV", planStart: "2027-01-05", planFinish: "2027-01-30", targetPct: 90, actualPct: 93.5, dieValue: "1", jigValue: "N/A", remark: null, imageFileName: null, modelFileName: null },
  { checkID: 2, npiPartID: 2, stage: "CV", planStart: "2027-01-05", planFinish: "2027-01-30", targetPct: 90, actualPct: 82, dieValue: "2", jigValue: "1", remark: "ขนาดรูเกินพิกัด", imageFileName: null, modelFileName: null },
];

export const MOCK_PROBLEMS: Problem[] = [
  { problemID: 1, projectID: 1, npiPartID: 2, taskID: null, prepItemID: null, area: "ACCURACY", title: "ขนาดรูเกินพิกัด", action: "ปรับแม่พิมพ์", ownerUserID: "U003", ownerName: "วิชัย ช่างคิด", dueDate: "2026-12-25", status: "IN_PROGRESS", isTopIssue: true },
  { problemID: 2, projectID: 1, npiPartID: null, taskID: 3, prepItemID: null, area: "SPTT", title: "ผล Simulation ล่าช้า", action: null, ownerUserID: "U004", ownerName: "นภา แสงทอง", dueDate: "2026-12-10", status: "WAITING", isTopIssue: false },
];
