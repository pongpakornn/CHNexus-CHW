"use client";

import { useCallback, useEffect, useState } from "react";
import { Checkbox } from "@/components/forms/Checkbox";
import { Modal } from "@/components/modals/Modal";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

// ALERT SETTINGS (Admin only): which positions get the OEE chat alerts. Admin always gets them · a chosen position still needs the OEE right.
//   GET / PUT /oee/alert-settings (script 170) · positions = null on PUT = back to the default (every head position)
type Pos = { position: string; total: number; withOee: number; head: boolean; selected: boolean };
type Who = { userId: string; name: string; position: string; admin: boolean };
type View = { ready: boolean; isDefault?: boolean; positions?: Pos[]; who?: Who[] };

const btn = "rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition hover:-translate-y-0.5 active:scale-95 disabled:pointer-events-none disabled:opacity-50";

export function AlertSettingsButton() {
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0); // new key per open = fresh state, no old list while the new one loads
  if (!me || !(me.userLevel === 1 || me.isMasterAdmin)) return null;
  return (
    <>
      <button type="button" onClick={() => (setN((x) => x + 1), setOpen(true))} className={`${btn} border border-line/60 bg-surface text-primary shadow-sm`}>ALERT SETTINGS</button>
      <AlertSettings key={n} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function AlertSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<View | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const apply = useCallback((x: View) => { setV(x); setSel((x.positions ?? []).filter((p) => p.selected).map((p) => p.position)); }, []);
  useEffect(() => {
    if (!open) return;
    api<View>("/oee/alert-settings").then((x) => { setErr(""); apply(x); }).catch((e) => setErr((e as Error).message || "โหลดไม่สำเร็จ"));
  }, [open, apply]);

  const save = async (positions: string[] | null) => {
    setBusy(true);
    try {
      apply(await api<View>("/oee/alert-settings", { method: "PUT", body: { positions } }));
      toast.show("OEE ALERT", positions ? "บันทึกตำแหน่งที่รับแจ้งเตือนแล้ว" : "ตั้งกลับค่าเริ่มต้นแล้ว (Admin + หัวหน้าทุกตำแหน่ง)", "ok");
    } catch (e) {
      toast.show("ERROR", (e as Error).message || "บันทึกไม่สำเร็จ", "error");
    } finally {
      setBusy(false);
    }
  };
  const toggle = (p: string, on: boolean) => setSel((s) => (on ? [...s, p] : s.filter((x) => x !== p)));
  // preview of the unsaved choice: Admin + users of the chosen positions that have the OEE right (the server returns the saved one after Save)
  const dirty = !!v?.positions && (v.positions.filter((p) => p.selected).map((p) => p.position).sort().join("|") !== [...sel].sort().join("|"));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="OEE • ALERT SETTINGS"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={() => save(null)} disabled={busy || !v?.ready || v.isDefault} className={`${btn} border border-line/60 bg-surface text-ink-soft`}>RESET DEFAULT</button>
          <button type="button" onClick={onClose} className={`${btn} border border-line/60 bg-surface text-ink-soft`}>CLOSE</button>
          <button type="button" onClick={() => save(sel)} disabled={busy || !v?.ready || !dirty} className={`${btn} bg-[#0284c7] text-white shadow-sm`}>{busy ? "SAVING…" : "SAVE"}</button>
        </div>
      }
    >
      {err ? (
        <p className="text-sm font-bold text-[var(--danger)]">{err}</p>
      ) : !v ? (
        <p className="text-xs font-semibold text-ink-soft">กำลังโหลด…</p>
      ) : !v.ready ? (
        <p className="text-sm font-bold text-[var(--danger)]">ยังไม่ได้รันสคริปต์ 170_Oee_Alert_Settings.sql บนฐานข้อมูล CHR-Nexus</p>
      ) : (
        <div className="grid gap-4">
          <p className="text-xs font-semibold leading-relaxed text-ink-soft">
            แจ้งเตือน OEE (แชท · ป๊อปอัพ · กระดิ่ง) ส่งถึง <b className="text-ink">Admin เสมอ</b> และตำแหน่งที่เลือกด้านล่าง <b className="text-ink">เฉพาะคนที่มีสิทธิ์ OEE</b> · ค่าเริ่มต้น = ทุกตำแหน่งหัวหน้า{v.isDefault ? " (ใช้อยู่ตอนนี้)" : ""}
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {(v.positions ?? []).map((p) => (
              <div key={p.position} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2">
                <Checkbox checked={sel.includes(p.position)} onChange={(on) => toggle(p.position, on)} label={<span className="text-[13px]">{p.position}{p.head && <span className="ml-1.5 rounded bg-[#eaf1ff] px-1 text-[9.5px] font-extrabold text-[#2563eb]">HEAD</span>}</span>} />
                <span className="shrink-0 text-[11px] font-extrabold text-ink-soft" title="มีสิทธิ์ OEE / ทั้งหมด">{p.withOee}/{p.total}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wide text-ink-soft">ผู้รับแจ้งเตือนตอนนี้{dirty ? " (ที่บันทึกไว้ · กด SAVE เพื่อใช้ตัวเลือกใหม่)" : ""} · {v.who?.length ?? 0} คน</div>
            <div className="max-h-56 overflow-auto rounded-xl border border-line/60">
              {(v.who ?? []).map((w) => (
                <div key={w.userId} className="flex items-center gap-2 border-b border-line/40 px-3 py-1.5 text-[12.5px] last:border-0">
                  <span className="min-w-0 flex-1 truncate font-bold text-ink">{w.name}</span>
                  <span className="shrink-0 truncate text-[11px] font-semibold text-ink-soft">{w.position || "-"}</span>
                  {w.admin && <span className="shrink-0 rounded bg-[#fef3c7] px-1 text-[9.5px] font-extrabold text-[#b45309]">ADMIN</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
