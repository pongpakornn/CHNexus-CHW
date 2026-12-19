"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loading, PageBody } from "@/components/layout/Page";
import { FilterBar, FilterChip, TABLE_BOX } from "@/components/tables/ListKit";
import { useCollapsed } from "@/components/tables/GroupRow";
import { MenuSelect } from "@/components/dropdowns/MenuSelect";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { SearchField } from "../../cims/store/Toolbar";
import { useAuth } from "@/lib/auth";
import { useLive } from "@/lib/live";
import { changedKeys, flashKeys, mergeByKey } from "@/lib/liveRows";
import { PROJECT_STATUS_LABEL, PROJECT_TYPE_LABEL, type Lookups, type Project, type ProjectStatus, type ProjectType } from "@/lib/npi";
import { deleteProject, getLookups, getProjects } from "@/lib/npiApi";
import { NewProjectButton, ProjectBanner } from "./ProjectBanner";
import { ProjectTable } from "./ProjectTable";
import { NewProjectModal } from "./NewProjectModal";

// 📐 NPI • PROJECT REGISTER: banner -> NEW PROJECT -> filters -> projects grouped by customer · live via useLive("npi")
export default function ProjectsPage() {
  const toast = useToast();
  const { confirm } = useDialogs();
  const router = useRouter();
  const { me } = useAuth();
  const [rows, setRows] = useState<Project[] | null>(null);
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [type, setType] = useState<ProjectType | "">("");
  const [customer, setCustomer] = useState("");
  const [collapsed, toggle] = useCollapsed();
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);
  const prev = useRef<Project[]>([]);

  const load = useCallback(
    async (live = false) => {
      const my = ++seq.current;
      try {
        const next = await getProjects();
        if (my !== seq.current) return; // a newer reply is on its way
        const keys = changedKeys(prev.current, next, (r) => r.projectID);
        prev.current = mergeByKey(prev.current, next, (r) => r.projectID);
        setRows(prev.current);
        setFailed(false);
        if (live && keys.length) flashKeys(keys);
      } catch {
        if (!live) setFailed(true); // previous rows stay on screen
      }
    },
    [],
  );
  useEffect(() => {
    const t = setTimeout(() => {
      load();
      getLookups().then(setLookups, () => toast.show("ERROR", "โหลดรายการตัวเลือกไม่สำเร็จ", "error"));
    }, 0);
    return () => clearTimeout(t);
  }, [load, toast]);
  useLive(["npi"], () => load(true));

  const shown = useMemo(() => {
    const words = dq.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (rows ?? []).filter(
      (p) =>
        (!status || p.status === status) &&
        (!type || p.projectType === type) &&
        (!customer || p.customerCode === customer) &&
        words.every((w) => `${p.projectName} ${p.description ?? ""} ${p.modelCode ?? ""} ${p.customerCode} ${p.customerName} ${p.leaderName}`.toLowerCase().includes(w)),
    );
  }, [rows, dq, status, type, customer]);
  const filtered = !!(q || status || type || customer);
  const clear = () => (setQ(""), setStatus(""), setType(""), setCustomer(""));
  const open = useCallback((id: number) => router.push(`/npi/projects/${id}`), [router]);
  const remove = useCallback(
    async (p: Project) => {
      if (!(await confirm({ title: "DELETE PROJECT", message: `ลบโครงการ "${p.projectName}" ใช่หรือไม่`, ok: "DELETE", danger: true }))) return;
      try {
        await deleteProject(p.projectID);
        toast.show("SUCCESS", "ลบโครงการแล้ว", "ok");
        load(true);
      } catch (e) {
        toast.show("ERROR", e instanceof Error ? e.message : "ลบโครงการไม่สำเร็จ", "error");
      }
    },
    [confirm, toast, load],
  );
  const customers = useMemo(() => [...new Map((rows ?? []).map((p) => [p.customerCode, p.customerName])).entries()].sort((a, b) => a[0].localeCompare(b[0])), [rows]);

  return (
    <PageBody>
      <ProjectBanner />
      {me?.can.npiAdd && lookups && (
        <div className="flex justify-end">
          <NewProjectButton onClick={() => setAdding(true)} />
        </div>
      )}
      <FilterBar>
        <SearchField value={q} onChange={setQ} placeholder="ค้นหาโครงการ, ลูกค้า, รุ่น, หัวหน้า..." />
        <div className="w-full sm:w-52">
          <MenuSelect ariaLabel="CUSTOMER" value={customer} onChange={setCustomer} options={[{ value: "", label: "ALL CUSTOMERS" }, ...customers.map(([c, n]) => ({ value: c, label: `${c} - ${n}` }))]} />
        </div>
        <div className="flex max-w-full gap-2 overflow-x-auto" role="group" aria-label="FILTER BY STATUS">
          <FilterChip on={!status} onClick={() => setStatus("")}>
            ALL
          </FilterChip>
          {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => (
            <FilterChip key={s} on={status === s} onClick={() => setStatus(status === s ? "" : s)}>
              {PROJECT_STATUS_LABEL[s].en}
            </FilterChip>
          ))}
        </div>
        <div className="flex max-w-full gap-2 overflow-x-auto" role="group" aria-label="FILTER BY TYPE">
          {(Object.keys(PROJECT_TYPE_LABEL) as ProjectType[]).map((t) => (
            <FilterChip key={t} on={type === t} onClick={() => setType(type === t ? "" : t)}>
              {PROJECT_TYPE_LABEL[t]}
            </FilterChip>
          ))}
        </div>
      </FilterBar>
      <div className={TABLE_BOX}>
        {failed && !rows ? (
          <div className="p-6 text-center text-sm font-bold text-danger">
            โหลดข้อมูลไม่สำเร็จ{" "}
            <button type="button" className="btn-ghost ml-2" onClick={() => load()}>
              RETRY
            </button>
          </div>
        ) : !rows ? (
          <Loading />
        ) : (
          <ProjectTable rows={shown} collapsed={collapsed} onToggle={toggle} onOpen={open} filtered={filtered} onClear={clear} onDelete={me?.can.npiDelete ? remove : undefined} />
        )}
      </div>
      {adding && lookups && <NewProjectModal lookups={lookups} onClose={() => setAdding(false)} onCreated={() => load(true)} />}
    </PageBody>
  );
}
