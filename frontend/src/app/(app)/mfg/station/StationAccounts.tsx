"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { Modal } from "@/components/modals/Modal";
import { useDialogs } from "@/components/modals/Dialogs";
import { useToast } from "@/components/notifications/Toasts";
import { Reveal } from "@/components/motion/Reveal";
import { ComboBox } from "@/components/dropdowns/ComboBox";
import { Select } from "@/components/dropdowns/Select";
import { Field } from "@/app/(app)/mfg/planning/PlanUi";
import { api } from "@/lib/api";
import { useLive } from "@/lib/live";
import { StationTable, UNLINKED, stationRows, type StAccount, type StActions, type StPoint, type StationData } from "./StationTable";

// 🖥 PRODUCTION › สร้างเครื่องหน้างาน (STATION ACCOUNTS, PLAN-1207 S) · API api/mfg/stations (MFG_STATION)
//   a station PC logs in with this USER ID / PASSWORD -> หน้างาน locked to its POINT -> the operator types the employee code
//   close = lock + unlink (the user row stays, history keeps its name)

type Edit = { acc: StAccount | null; point: StPoint | null };

function StationModal({ data, edit, onClose, onSaved }: { data: StationData; edit: Edit; onClose: () => void; onSaved: (msg: string) => void }) {
  const toast = useToast();
  const acc = edit.acc;
  const start = edit.point ?? data.points.find((p) => p.code === acc?.point) ?? null;
  const [zone, setZone] = useState(start?.zone ?? "");
  const [point, setPoint] = useState(start?.code ?? "");
  const [userId, setUserId] = useState("");
  const [name, setName] = useState(acc?.name ?? "");
  const [pwd, setPwd] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const taken = useMemo(() => new Map(data.accounts.filter((a) => a.point && a.userId !== acc?.userId).map((a) => [a.point!.toUpperCase(), a.userId])), [data, acc]);
  const zones = useMemo(() => [...new Set(data.points.map((p) => p.zone))].sort().map((z) => ({ value: z, label: z })), [data]);
  const points = data.points
    .filter((p) => p.zone === zone && !taken.has(p.code.toUpperCase()))
    .map((p) => ({ value: p.code, label: p.code, sub: [p.name, p.kind].filter(Boolean).join(" · ") }));

  const errZone = !zone ? "กรุณาเลือก ZONE" : null;
  const errPoint = !point ? (zone && points.length === 0 ? "ZONE นี้ไม่มีจุดว่าง (ทุกจุดมีบัญชีแล้ว)" : "กรุณาเลือก POINT") : null;
  const errId = acc ? null : !/^[A-Za-z0-9._-]{1,20}$/.test(userId.trim()) ? "USER ID ใช้ได้เฉพาะ A-Z 0-9 . _ - ยาวไม่เกิน 20 ตัว" : null;
  const errName = !name.trim() ? "กรุณากรอก NAME" : null;
  const errPwd = !acc && !pwd ? "กรุณากรอก PASSWORD" : null;

  const save = async () => {
    setTried(true);
    if (errZone || errPoint || errId || errName || errPwd || busy) return;
    setBusy(true);
    try {
      const body = { userId: userId.trim(), name: name.trim(), password: pwd, point };
      const r = acc
        ? await api<{ message: string }>(`/mfg/stations/${encodeURIComponent(acc.userId)}`, { method: "PUT", body })
        : await api<{ message: string }>("/mfg/stations", { method: "POST", body });
      onSaved(r.message);
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={acc ? `EDIT STATION • ${acc.userId}` : "NEW STATION ACCOUNT"}
      footer={
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost" onClick={onClose}>
            CANCEL
          </button>
          <button className="btn bg-accent" disabled={busy} onClick={save}>
            {busy ? "SAVING..." : "SAVE"}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="ZONE" error={tried ? errZone : null}>
          <ComboBox ariaLabel="ZONE" value={zone} onChange={(z) => (setZone(z), setPoint(""))} options={zones} placeholder="เลือก ZONE" />
        </Field>
        <Field label="POINT" error={tried ? errPoint : null} note="จุดงานของ ZONE ที่ยังไม่มีบัญชีเครื่องหน้างาน">
          <ComboBox ariaLabel="POINT" value={point} onChange={setPoint} options={points} placeholder={zone ? "เลือกจุดงาน" : "เลือก ZONE ก่อน"} disabled={!zone} mono />
        </Field>
        <Field label="USER ID" error={tried ? errId : null} note={acc ? "USER ID เปลี่ยนไม่ได้" : "ใช้ Login ที่เครื่องหน้างาน"}>
          <input className="field font-mono" value={acc ? acc.userId : userId} disabled={!!acc} maxLength={20} autoComplete="off" onChange={(e) => setUserId(e.target.value.replace(/\s/g, ""))} placeholder="เช่น ST-PRESS01" />
        </Field>
        <Field label="NAME" error={tried ? errName : null}>
          <input className="field" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="เช่น เครื่องหน้างาน PRESS 01" />
        </Field>
        <Field label="PASSWORD" error={tried ? errPwd : null} note={acc ? "เว้นว่าง = ไม่เปลี่ยนรหัสผ่าน" : undefined} className="sm:col-span-2">
          <input className="field" type="password" value={pwd} maxLength={100} autoComplete="new-password" onChange={(e) => setPwd(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export default function StationAccounts() {
  const toast = useToast();
  const { confirm } = useDialogs();
  const [data, setData] = useState<StationData | null>(null);
  const [q, setQ] = useState("");
  const [zone, setZone] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);

  const load = useCallback(
    async (live = false) => {
      try {
        setData(await api<StationData>("/mfg/stations"));
      } catch (e) {
        if (!live) toast.show("ERROR", (e as Error).message, "error");
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  useLive(["station", "master"], () => load(true));

  const act = useMemo<StActions | undefined>(() => {
    if (!data) return undefined;
    const run = async (p: Promise<{ message: string }>) => {
      try {
        toast.show("SUCCESS", (await p).message, "ok");
        load(true);
      } catch (e) {
        toast.show("ERROR", (e as Error).message, "error");
      }
    };
    return {
      can: data.can,
      onCreate: (p) => setEdit({ acc: null, point: p }),
      onEdit: (a) => setEdit({ acc: a, point: null }),
      onLock: async (a) => {
        if (!a.isLocked && !(await confirm({ title: "LOCK STATION", message: `ล็อก ${a.userId} (${a.point ?? "-"}) ใช่หรือไม่\nเครื่องหน้างานนี้จะ Login ไม่ได้จนกว่าจะปลดล็อก`, ok: "LOCK", danger: true }))) return;
        run(api(`/mfg/stations/${encodeURIComponent(a.userId)}/lock`, { method: "POST", body: { locked: !a.isLocked } }));
      },
      onClose: async (a) => {
        if (!(await confirm({ title: "CLOSE ACCOUNT", message: `ปิดบัญชี ${a.userId} ใช่หรือไม่\nบัญชีจะถูกล็อกและเอาออกจากจุด ${a.point ?? "-"} (ไม่ลบประวัติ)`, ok: "CLOSE", danger: true }))) return;
        run(api(`/mfg/stations/${encodeURIComponent(a.userId)}`, { method: "DELETE" }));
      },
    };
  }, [data, toast, confirm, load]);

  const zones = useMemo(() => (data ? [...new Set(stationRows(data).map((r) => r.zone))].sort((a, b) => (a === UNLINKED ? 1 : b === UNLINKED ? -1 : a.localeCompare(b))) : []), [data]);
  const count = data?.accounts.filter((a) => a.isStation && a.point).length ?? 0;

  return (
    <PageBody>
      <PageHeader
        icon="/icons/user.png"
        title="STATION ACCOUNTS"
        subtitle="PRODUCTION • สร้างเครื่องหน้างาน"
        actions={
          data?.can.add && (
            <button className="btn bg-accent" onClick={() => setEdit({ acc: null, point: null })}>
              + NEW STATION
            </button>
          )
        }
      />
      <div className="rounded-xl border border-info/30 bg-info/10 px-4 py-2.5 text-sm font-bold text-ink">
        ℹ️ เครื่องหน้างาน Login ด้วย USER ID / PASSWORD นี้ → เปิดหน้างานของ POINT นั้นทันที → พนักงานกรอกรหัสพนักงานก่อนเริ่มงาน
      </div>
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="ค้นหา ZONE, POINT, USER ID, NAME..." className="min-w-[220px] flex-1" />
            <div className="w-full sm:w-56">
              <Select ariaLabel="ZONE" value={zone} onChange={setZone} options={[{ value: "", label: "ALL ZONES" }, ...zones.map((z) => ({ value: z, label: z }))]} />
            </div>
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-extrabold text-white">{count.toLocaleString()} STATIONS</span>
            <span className="rounded-full bg-ink-soft px-3 py-1 text-xs font-extrabold text-white">{data.points.length.toLocaleString()} POINTS</span>
          </div>
          <Reveal>
            <Card title="STATION ACCOUNTS BY ZONE">
              <StationTable data={data} query={q} zone={zone} act={act} />
            </Card>
          </Reveal>
        </>
      )}
      {edit && data && (
        <StationModal
          data={data}
          edit={edit}
          onClose={() => setEdit(null)}
          onSaved={(m) => {
            setEdit(null);
            toast.show("SUCCESS", m, "ok");
            load(true);
          }}
        />
      )}
    </PageBody>
  );
}
