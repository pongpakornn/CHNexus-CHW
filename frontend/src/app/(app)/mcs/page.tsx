"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Empty, Loading, PageBody } from "@/components/layout/Page";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { mergeByKey } from "@/lib/liveRows";
import { FAMILY_COLOR, type McsSummary } from "@/lib/mcs";

// 📦 MCS landing: hero like /pc and /logistics + one card per report family (counts live) -> /mcs/materials?family=CODE
const TITLE = ["Material & Costing", "System"];

export default function Page() {
  const [d, setD] = useState<McsSummary | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await api<McsSummary>("/mcs/summary");
      setD((cur) => (cur ? { ...r, families: mergeByKey(cur.families, r.families, (f) => f.code) } : r));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["mcs"], load);
  let w = 0;
  return (
    <PageBody>
      <section className="sys-stage" data-reveal="own">
        <div className="sys-hero">
          <div className="sys-hero-tx">
            <small>CHR-NEXUS · MCS</small>
            <h2>
              {TITLE.map((line) => (
                <span key={line} className="sys-line">
                  {line.split(" ").map((word) => (
                    <span key={word} className="sys-word" style={{ "--w": w++ } as React.CSSProperties}>
                      {word}
                    </span>
                  ))}
                </span>
              ))}
            </h2>
            <i aria-hidden />
            <p>เลือกกลุ่มวัสดุที่ต้องการดูรายการ</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="sys-hero-art" src="/images/systems/stamping-cell-art.webp" alt="" width={972} height={941} />
        </div>
        {err && !d ? (
          <Empty>โหลดข้อมูลไม่สำเร็จ: {err}</Empty>
        ) : !d ? (
          <Loading />
        ) : d.families.length === 0 ? (
          <Empty>ยังไม่มีกลุ่มวัสดุ</Empty>
        ) : (
          <div className="sys-grid">
            {d.families.map((f, i) => (
              <Link key={f.code} href={`/mcs/materials?family=${f.code}`} className="sys-card" style={{ "--i": i, "--c": FAMILY_COLOR[f.code] ?? "#0369a1" } as React.CSSProperties}>
                <span className="sys-art" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/systems/mcs.webp" alt="" />
                </span>
                <span className="sys-tx">
                  <b>{f.code}</b>
                  <span>
                    {f.name} · {f.materials.toLocaleString()} MATERIALS · {f.uses.toLocaleString()} USES
                  </span>
                </span>
                <span className="sys-go" aria-hidden>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </PageBody>
  );
}
