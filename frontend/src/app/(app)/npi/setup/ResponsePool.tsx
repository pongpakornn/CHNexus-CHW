"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Empty, Loading, SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { useLive } from "@/lib/live";
import { loadPool, savePool } from "./data";
import { matchesPool, type PoolData, type PoolItem, type PoolKind } from "./poolRule";

// NPI > SETUP > RESPONSE POOL: who can be picked as RESPONSE (receives the sign / approve request) in SPTT tasks
const GROUPS: { kind: PoolKind; key: keyof PoolData["options"]; title: string; th: string }[] = [
  { kind: "DIVISION", key: "divisions", title: "DIVISION", th: "ฝ่าย" },
  { kind: "SECTION", key: "sections", title: "SECTION", th: "แผนก" },
  { kind: "UNIT", key: "units", title: "UNIT", th: "หน่วย" },
  { kind: "POSITION", key: "positions", title: "POSITION", th: "ตำแหน่ง" },
];
const k = (kind: PoolKind, value: string) => `${kind}|${value}`;
const keyOf = (items: PoolItem[]) => items.map((i) => k(i.kind, i.value)).sort().join("\n");

export function ResponsePool() {
  const toast = useToast();
  const [data, setData] = useState<PoolData | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [base, setBase] = useState("");
  const dirtyRef = useRef(false);
  const seq = useRef(0);

  const apply = useCallback((d: PoolData) => {
    setBase(keyOf(d.items));
    setData(d);
    if (!dirtyRef.current) setSel(new Set(d.items.map((i) => k(i.kind, i.value)))); // never overwrite unsaved picks
  }, []);
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try { const d = await loadPool(); if (n === seq.current) { setFailed(false); apply(d); } } catch { if (n === seq.current) setFailed(true); }
  }, [apply]);
  useLive(["npi"], refresh);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);

  const items: PoolItem[] = useMemo(() => [...sel].map((s) => { const i = s.indexOf("|"); return { kind: s.slice(0, i) as PoolKind, value: s.slice(i + 1) }; }), [sel]);
  const dirty = !!data && [...sel].sort().join("\n") !== base;
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  const matched = useMemo(() => (data ? data.users.filter((u) => matchesPool(u, items)) : []), [data, items]);

  const toggle = (key: string) => setSel((p) => { const n = new Set(p); if (!n.delete(key)) n.add(key); return n; });
  const setGroup = (kind: PoolKind, values: string[], on: boolean) => setSel((p) => {
    const n = new Set(p);
    for (const v of values) { if (on) n.add(k(kind, v)); else n.delete(k(kind, v)); }
    return n;
  });
  const reset = () => data && setSel(new Set(data.items.map((i) => k(i.kind, i.value))));
  const save = async () => {
    setSaving(true);
    try {
      const d = await savePool(items);
      dirtyRef.current = false;
      apply(d); setSel(new Set(d.items.map((i) => k(i.kind, i.value))));
      toast.show("SUCCESS", "บันทึกกลุ่มผู้รับผิดชอบแล้ว", "ok");
    } catch (e) { toast.show("ERROR", e instanceof Error ? e.message : "บันทึกไม่สำเร็จ", "error"); }
    finally { setSaving(false); }
  };

  const nq = q.trim().toLowerCase();
  return (
    <Card
      title="RESPONSE POOL"
      actions={
        <div className="flex gap-2">
          <button className="btn-ghost" disabled={!dirty || saving} onClick={reset}>RESET</button>
          <button className="btn bg-accent" disabled={!dirty || saving} onClick={() => void save()}>{saving ? "SAVING..." : "SAVE"}</button>
        </div>
      }
    >
      {!data ? (failed ? <div role="alert" className="m-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">โหลดข้อมูลไม่สำเร็จ <button className="ml-2 font-bold underline" onClick={() => void refresh()}>RETRY</button></div> : <Loading compact />) : (
        <div className="flex flex-col gap-4 p-3">
          <p className="text-sm text-ink-soft">กำหนดว่าใครเลือกเป็นผู้รับผิดชอบ / ผู้อนุมัติงาน SPTT ได้ (ไม่เลือกฝ่าย / แผนก / หน่วย = ทุกหน่วยงาน · ไม่เลือกตำแหน่ง = หัวหน้าและผู้จัดการ)</p>
          <SearchBox value={q} onChange={setQ} placeholder="ค้นหาฝ่าย / แผนก / หน่วย / ตำแหน่ง..." />
          <div className="grid gap-4 lg:grid-cols-2">
            {GROUPS.map((g) => {
              const opts = [...data.options[g.key], ...data.items.filter((i) => i.kind === g.kind && !data.options[g.key].some((o) => o.value === i.value)).map((i) => ({ value: i.value, count: 0 }))];
              const shown = nq ? opts.filter((o) => o.value.toLowerCase().includes(nq)) : opts;
              const picked = opts.filter((o) => sel.has(k(g.kind, o.value))).length;
              return (
                <section key={g.kind} className="min-w-0 rounded-xl border border-line/40 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide">{g.title} <span className="font-bold text-ink-soft">({g.th}) · {picked}/{opts.length}</span></h3>
                    <div className="ml-auto flex gap-1.5">
                      <button className="text-xs font-extrabold text-accent hover:underline" onClick={() => setGroup(g.kind, shown.map((o) => o.value), true)}>SELECT ALL</button>
                      <button className="text-xs font-extrabold text-ink-soft hover:underline" onClick={() => setGroup(g.kind, shown.map((o) => o.value), false)}>CLEAR</button>
                    </div>
                  </div>
                  {!shown.length ? <p className="text-xs text-ink-soft">ไม่พบรายการ</p> : (
                    <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                      {shown.map((o) => {
                        const on = sel.has(k(g.kind, o.value));
                        return (
                          <button key={o.value} type="button" aria-pressed={on} onClick={() => toggle(k(g.kind, o.value))} className={`max-w-full rounded-full border px-3 py-1 text-xs font-extrabold transition active:scale-95 ${on ? "border-accent bg-accent text-white" : "border-line/60 bg-surface"}`}>
                            <span className="break-words">{o.value}</span> <span className={on ? "text-white/80" : "text-ink-soft"}>{o.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          <div className="rounded-xl bg-accent-soft/40 p-3">
            <div className="text-sm font-extrabold">ตรงเงื่อนไข {matched.length} คน</div>
            {!matched.length ? <Empty>ไม่มีใครตรงเงื่อนไข</Empty> : (
              <ul className="mt-2 grid max-h-64 gap-x-4 gap-y-1 overflow-y-auto text-xs sm:grid-cols-2 xl:grid-cols-3">
                {matched.map((u) => <li key={u.userID} className="truncate"><b>{u.fullName}</b> · {u.position ?? "-"} · {u.section ?? u.department ?? "-"}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
