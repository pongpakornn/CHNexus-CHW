// NPI data access: real /api/npi when NPI_USE_MOCK is false, typed fixtures otherwise (switch lives in npi.ts). Mock = in-memory, resets on reload.
import { api } from "./api";
import { NPI_USE_MOCK, type Lookups, type NewProjectBody, type Project } from "./npi";
import { MOCK_LOOKUPS, MOCK_PROJECTS } from "./npi.mock";

let mockProjects = [...MOCK_PROJECTS];

export async function getProjects(): Promise<Project[]> {
  if (!NPI_USE_MOCK) return api<Project[]>("/npi/projects");
  return mockProjects.map((p) => ({ ...p }));
}

// cached: one in-flight promise shared by every screen, refreshed after 5 min or with force=true (a failed call is not kept)
let lookupsP: Promise<Lookups> | null = null;
let lookupsAt = 0;
export function getLookups(force = false): Promise<Lookups> {
  if (force || !lookupsP || Date.now() - lookupsAt > 300_000) {
    lookupsAt = Date.now();
    const p = NPI_USE_MOCK ? Promise.resolve(MOCK_LOOKUPS) : api<Lookups>("/npi/lookups");
    lookupsP = p;
    p.catch(() => lookupsP === p && (lookupsP = null));
  }
  return lookupsP;
}

export async function createProject(b: NewProjectBody): Promise<{ projectID: number }> {
  if (!NPI_USE_MOCK) return api<{ projectID: number }>("/npi/projects", { method: "POST", body: b });
  const name = (id: string) => MOCK_LOOKUPS.users.find((u) => u.userID === id)?.fullName ?? id;
  const projectID = Math.max(0, ...mockProjects.map((p) => p.projectID)) + 1;
  mockProjects = [
    ...mockProjects,
    {
      projectID, projectName: b.projectName, description: b.description || null, projectType: b.projectType, customerCode: b.customerCode,
      customerName: MOCK_LOOKUPS.customers.find((c) => c.code === b.customerCode)?.name ?? b.customerCode, modelCode: b.modelCode || null,
      leaderUserID: b.leaderUserID, leaderName: name(b.leaderUserID), memberUserIDs: b.memberUserIDs, memberNames: b.memberUserIDs.map(name), startDate: b.startDate, endDate: b.endDate,
      status: "PLANNING", targetSpttPct: 95, targetPrepPn: null, targetAccuracyNg: 0, imageFileName: null, spttPct: 0, updatedAt: new Date().toISOString(), updatedBy: null, updatedByName: null,
    },
  ];
  return { projectID };
}

export async function deleteProject(id: number): Promise<void> {
  if (!NPI_USE_MOCK) return void (await api(`/npi/projects/${id}`, { method: "DELETE" }));
  mockProjects = mockProjects.filter((p) => p.projectID !== id);
}
