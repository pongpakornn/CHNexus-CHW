"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ComponentType } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { ProjectHeader } from "./ProjectHeader";
import { StatCards, type CardFilter } from "./StatCards";
import { useProject } from "./useProject";

type TabProps = { projectId: number; filter?: string | null };
const Skeleton = () => <div className="h-64 animate-pulse rounded-2xl bg-[#eef0fb]" aria-hidden />;
const lazy = (l: () => Promise<{ default: ComponentType<never> }>) => dynamic(l, { loading: Skeleton }) as unknown as ComponentType<TabProps>;
const SpttTab = lazy(() => import("../sptt/SpttTab"));
const PrepTab = lazy(() => import("../prep/PrepTab"));
const AccuracyTab = lazy(() => import("../accuracy/AccuracyTab"));
const PartsTab = lazy(() => import("../parts/PartsTab"));
const IssuesTab = lazy(() => import("../issues/IssuesTab"));

const TABS = [
  { k: "sptt", label: "SPTT READINESS", C: SpttTab },
  { k: "prep", label: "PRODUCTION PREPARATION", C: PrepTab },
  { k: "accuracy", label: "PART ACCURACY", C: AccuracyTab },
  { k: "parts", label: "PARTS", C: PartsTab },
  { k: "issues", label: "ISSUES", C: IssuesTab },
] as const;

export function ProjectPage({ id }: { id: number }) {
  const { data, state, reload } = useProject(id);
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const tab = TABS.find(t => t.k === sp.get("tab"))?.k ?? "sptt";
  const filter = (["done", "ontime", "late"].includes(sp.get("f") ?? "") ? sp.get("f") : null) as CardFilter;

  const go = (set: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(set)) {
      if (v == null) q.delete(k);
      else q.set(k, v);
    }
    router.replace(`${path}?${q}`, { scroll: false });
  };

  if (state === "missing") return <div className="p-8 text-center text-[14px] text-[#6b7090]">ไม่พบโครงการนี้ <Link className="font-semibold text-[#4f46e5] underline" href="/npi/projects">กลับไปทะเบียนโครงการ</Link></div>;
  if (!data)
    return state === "error" ? (
      <div role="alert" className="m-6 flex items-center gap-3 rounded-2xl border border-[#fecdd3] bg-[#fff1f2] p-4 text-[13px] text-[#9f1239]">
        โหลดข้อมูลไม่สำเร็จ
        <button type="button" onClick={() => void reload()} className="rounded-full bg-[#e11d48] px-3 py-1 text-[12px] font-bold text-white">RETRY</button>
      </div>
    ) : (
      <div className="flex flex-col gap-4 p-4 sm:p-6" aria-busy>
        <div className="h-20 animate-pulse rounded-2xl bg-[#eef0fb]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map(n => <div key={n} className="h-[132px] animate-pulse rounded-[22px] bg-[#eef0fb]" />)}
        </div>
      </div>
    );

  const { kpi, bars } = data;
  const Active = TABS.find(t => t.k === tab)!.C;
  return (
    <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
      <title>{`NPI • ${kpi.project.projectName} • ${TABS.find(t => t.k === tab)!.label}`}</title>
      <ProjectHeader p={kpi.project}>
      <StatCards
        kpi={kpi}
        bars={bars}
        filter={filter}
        onFilter={f => go({ f, tab: f ? "sptt" : sp.get("tab") })}
        onBar={(g, key) => go(g === "sptt" ? { tab: "sptt", sptt: key } : { tab: g })}
      />
      </ProjectHeader>
      <div role="tablist" aria-label="PROJECT SECTIONS" className="sticky top-0 z-10 -mx-1 flex gap-1.5 overflow-x-auto bg-surface px-1 py-1.5">
        {TABS.map(t => (
          <button key={t.k} role="tab" type="button" id={`npi-tab-${t.k}`} aria-selected={tab === t.k} aria-controls="npi-tabpanel" onClick={() => go({ tab: t.k })}
            className={`min-h-[36px] shrink-0 rounded-full px-4 text-[12px] font-bold tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366f1] ${tab === t.k ? "bg-[#6366f1] text-white" : "bg-[#eef0fb] text-[#3b3f8f] hover:bg-[#e0e3f8]"}`}>
            {t.label}
          </button>
        ))}
      </div>
      <div id="npi-tabpanel" role="tabpanel" aria-labelledby={`npi-tab-${tab}`}>
        <Reveal key={tab}>
          <Active projectId={id} filter={filter} />
        </Reveal>
      </div>
    </div>
  );
}
