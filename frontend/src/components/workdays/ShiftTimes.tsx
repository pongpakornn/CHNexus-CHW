"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Loading } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { ClockField } from "@/components/forms/ClockField";
import { api } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useLive } from "@/lib/live";

// 🕗 COMPANY WORKDAYS › SHIFT TIMES: DAY / NIGHT hours used by the OEE Dashboard shift filter (EDIT right of the workday calendar, server checks again)
type Row = { code: "DAY" | "NIGHT"; name: string; start: string; end: string; updatedBy: string | null; updatedDate: string | null };
type Res = { canEdit: boolean; ready: boolean; rows: Row[] };
type Form = Record<Row["code"], { name: string; start: string; end: string }>;

const hours = (s: string, e: string) => (((+e.slice(0, 2) - +s.slice(0, 2)) % 24) + 24) % 24 || 24;
const crosses = (s: string, e: string) => e <= s;
const toForm = (rows: Row[]): Form => {
  const f: Form = { DAY: { name: "DAY", start: "08:00", end: "20:00" }, NIGHT: { name: "NIGHT", start: "20:00", end: "08:00" } };
  rows.forEach((r) => (f[r.code] = { name: r.name, start: r.start, end: r.end }));
  return f;
};
const same = (a: Form, b: Form) => (["DAY", "NIGHT"] as const).every((c) => a[c].name === b[c].name && a[c].start === b[c].start && a[c].end === b[c].end);

export function ShiftTimes() {
  const toast = useToast();
  const [data, setData] = useState<Res | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Form | null>(null); // last server copy (render) ...
  const base = useRef<Form | null>(null); // ... and for load(): a live refresh never overwrites a form the user has changed

  const load = useCallback(
    async (quiet = false) => {
      try {
        const r = await api<Res>("/maxmin/workdays/shifts");
        const next = toForm(r.rows);
        setData(r);
        const prev = base.current; // read before the updater: React may run it after the line below
        base.current = next;
        setF((cur) => (cur && prev && !same(cur, prev) ? cur : next));
        setSaved(next);
      } catch (e) {
        if (quiet) return;
        toast.show("ERROR", "โหลดเวลากะไม่สำเร็จ\n" + (e as Error).message, "error");
        setData((d) => d ?? { canEdit: false, ready: false, rows: [] });
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["maxmin"], () => load(true));

  const dirty = !!f && !!saved && !same(f, saved);
  const set = (c: Row["code"], p: Partial<Form["DAY"]>) => setF((o) => o && { ...o, [c]: { ...o[c], ...p } });

  async function save() {
    if (!f) return;
    for (const c of ["DAY", "NIGHT"] as const) {
      const x = f[c];
      if (!x.start || !x.end) return toast.show("WARNING", `กรุณาเลือกเวลาเริ่ม และเวลาสิ้นสุดของกะ ${c}`, "warn");
      if (!x.start.endsWith(":00") || !x.end.endsWith(":00")) return toast.show("WARNING", "เวลากะต้องเป็นชั่วโมงเต็ม (เช่น 08:00)", "warn");
      if (x.start === x.end) return toast.show("WARNING", `เวลาเริ่มกับเวลาสิ้นสุดของกะ ${c} ต้องไม่เท่ากัน`, "warn");
    }
    setBusy(true);
    try {
      const res = await api<{ message: string }>("/maxmin/workdays/shifts", { method: "PUT", body: { rows: (["DAY", "NIGHT"] as const).map((c) => ({ code: c, ...f[c] })) } });
      toast.show("SAVED", res.message, "ok");
      base.current = f; // mark clean now, the refetch below brings the server copy
      setSaved(f);
      load(true);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const edit = !!data?.canEdit && data.ready;
  return (
    <Card title="🕗 SHIFT TIMES • เวลาทำงานของกะ" bodyClass="p-4 md:p-5">
      <p className="mb-3 text-xs font-bold text-ink-soft">
        ใช้กับตัวกรองกะของหน้า OEE DASHBOARD · เวลาต้องเป็นชั่วโมงเต็ม · เวลาสิ้นสุดน้อยกว่าเวลาเริ่ม = ข้ามเที่ยงคืน · หน้า LIVE / MACHINE RESULT / GROUP MONITOR ยังนับกะตาม FiSMaC เสมอ (08:00 / 20:00)
      </p>
      {!data || !f ? (
        <Loading />
      ) : !data.ready ? (
        <p className="rounded-2xl border border-line/70 p-4 text-sm font-semibold text-ink-soft">ยังไม่ได้ติดตั้งตารางเวลากะบนฐานข้อมูล · ยังตั้งเวลากะไม่ได้ (OEE DASHBOARD ใช้ 08:00 / 20:00 ไปก่อน)</p>
      ) : (
        <div className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-2">
            {(["DAY", "NIGHT"] as const).map((c) => {
              const x = f[c];
              const r = data.rows.find((y) => y.code === c);
              const ok = x.start && x.end && x.start !== x.end;
              return (
                <div key={c} className="grid gap-3 rounded-2xl border border-line/70 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-sm font-extrabold uppercase text-ink">{c === "DAY" ? "☀" : "🌙"} {c}</b>
                    {ok && (
                      <span className="text-xs font-bold text-ink-soft">
                        {hours(x.start, x.end)} ชม.{crosses(x.start, x.end) && <span className="ml-1 text-[10px]">(+1 วัน)</span>}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <ClockField label="START" value={x.start} onChange={(v) => set(c, { start: v })} clearable={false} disabled={!edit || busy} />
                    <ClockField label="END" value={x.end} onChange={(v) => set(c, { end: v })} clearable={false} disabled={!edit || busy} />
                  </div>
                  <span className="text-[11px] font-semibold text-ink-soft">{r?.updatedDate ? `แก้ไขล่าสุด ${stamp(r.updatedDate)}${r.updatedBy ? ` โดย ${r.updatedBy}` : ""}` : "ยังไม่เคยแก้ไข"}</span>
                </div>
              );
            })}
          </div>
          {edit && (
            <div className="flex justify-end gap-2">
              {dirty && <button type="button" className="btn-ghost" disabled={busy} onClick={() => setF(saved)}>✕ CANCEL</button>}
              <button type="button" className="btn min-w-[140px] bg-accent" disabled={busy || !dirty} onClick={save}>{busy ? "…" : "💾 SAVE"}</button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
