"use client";

import { RowAction } from "@/components/button-action/RowAction";
import { ActionMenu } from "@/components/menus/ActionMenu";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/notifications/Toasts";
import { useDialogs } from "@/components/modals/Dialogs";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { api, download, upload } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";
import { useRouter } from "next/navigation";
import { ContactModal } from "./ContactModal";
import { EmployeeCardModal } from "./EmployeeCardModal";
import { PermissionModal } from "./PermissionModal";
import type { Can, User } from "./types";
import { UserEditModal } from "./UserEditModal";
import { StationView } from "./StationView";
import { Modal } from "@/components/modals/Modal";
import { useAuth } from "@/lib/auth";
import ActivityLogPage from "../../cims/activity-log/ActivityLogPage";
import { useLive } from "@/lib/live";
import { ImportReview } from "@/components/import/ImportReview";
import type { ImportPreview } from "@/components/import/types";
import { APP_NAME } from "@/lib/edition";
import { pathAllowed } from "@/lib/editionMenu";

const LEVEL_TONE: Record<number, string> = { 1: "var(--danger)", 2: "var(--accent)", 3: "var(--info)" };

type LoginLock = { userId: string; name: string; fails: number; lockCount: number; lockedUntil: string };

// 👥 USER MANAGEMENT (UserManagementView): การ์ดผู้ใช้ - ดู / เพิ่ม / แก้ไข / ลบ / กำหนดสิทธิ์ / Import / ALERT CONTACT
export default function UsersPage() {
  const toast = useToast();
  const dlg = useDialogs();
  const router = useRouter();
  const [users, setUsers] = useState<User[] | null>(null);
  const [can, setCan] = useState<Can | null>(null);
  const [me, setMe] = useState("");
  const [key, setKey] = useState("");
  const k = useDebounced(key, 200);
  const [edit, setEdit] = useState<{ user: User | null } | null>(null);
  const [perm, setPerm] = useState<{ userId: string; readOnly: boolean } | null>(null);
  const [contact, setContact] = useState<((saved: boolean) => void) | null>(null);
  const [cardOpen, setCardOpen] = useState(false); // 🪪 PRINT EMPLOYEE CARD
  const [logOpen, setLogOpen] = useState(false); // 🕘 ACTIVITY LOG (ทุกระบบ) ในหน้าต่าง
  const [stView, setStView] = useState(false); // 🖥 STATION ACCOUNTS table (grouped by ZONE)
  const { me: auth } = useAuth();
  const canLog = !!auth && (auth.userLevel === 1 || !!auth.can.activityLog);
  const [busy, setBusy] = useState(false);
  // 🔓 ล็อกชั่วคราว (รหัสผ่านผิดหลายครั้ง) - แยกจากช่อง LOCK ถาวร
  const [locks, setLocks] = useState<LoginLock[]>([]);
  const [locksOpen, setLocksOpen] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef("");

  const load = useCallback(
    async (live = false) => {
      try {
        const r = await api<{ can: Can; me: string; users: User[] }>("/users");
        setUsers(r.users);
        setCan(r.can);
        setMe(r.me);
        if (r.can.edit) setLocks(await api<LoginLock[]>("/users/login-locks").catch(() => []));
      } catch (e) {
        if (!live) toast.show("ERROR", "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ\n" + (e as Error).message, "error");
      }
    },
    [toast],
  );

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // ?locks=1 (ลิงก์จากแจ้งเตือน Admin) = เปิดหน้าต่างปลดล็อกทันที
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("locks") !== "1") return;
    const t = setTimeout(() => setLocksOpen(true), 0);
    return () => clearTimeout(t);
  }, []);

  async function unlock(l: LoginLock) {
    try {
      const r = await api<{ message: string }>(`/users/login-locks/${encodeURIComponent(l.userId)}/unlock`, { method: "POST" });
      toast.show("Unlocked", r.message, "ok");
      setLocks((x) => x.filter((y) => y.userId !== l.userId));
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }

  // ⚡ เรียลไทม์ 3 วินาที (คงคำค้นไว้)
  useLive(
    ["data", "profile", "signature"],
    async () => {
      const r = await api<{ token: string }>("/users/token");
      if (tokenRef.current && r.token !== tokenRef.current) load(true);
      tokenRef.current = r.token;
    },
    10000,
  );

  // ตรงที่สุดขึ้นก่อน: USER ID ตรงเป๊ะ > ขึ้นต้นด้วยคำค้น > มีคำค้นอยู่ข้างใน
  const list = useMemo(() => {
    const all = users ?? [];
    const q = k.trim().toLowerCase();
    if (!q) return all;
    const rank = (u: User) => (u.userId.toLowerCase() === q ? 0 : u.userId.toLowerCase().startsWith(q) || (u.name ?? "").toLowerCase().startsWith(q) ? 1 : 2);
    return all
      .filter((u) => [u.userId, u.name, u.position, u.department, u.section, u.division, u.levelText, u.statusText].some((v) => v && v.toLowerCase().includes(q)))
      .sort((a, b) => rank(a) - rank(b));
  }, [users, k]);

  const closePerm = useCallback(() => setPerm(null), []);
  const editContacts = () => new Promise<boolean>((resolve) => setContact(() => resolve));

  async function remove(u: User) {
    if (u.userId.toLowerCase() === me.toLowerCase()) return toast.show("WARNING", "ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้", "warn");
    if (u.isMasterAdmin) return toast.show("WARNING", `${u.userId} เป็นผู้ดูแลระบบหลัก (Master Admin) ลบไม่ได้`, "warn");
    if (!(await dlg.confirm({ title: "DELETE USER", message: `ลบผู้ใช้ ${u.userId}\n${u.name}\n\nสิทธิ์ทั้งหมดของผู้ใช้นี้จะถูกลบด้วย ยืนยันหรือไม่?`, ok: "DELETE", danger: true }))) return;
    try {
      const r = await api<{ message: string }>(`/users/${encodeURIComponent(u.userId)}`, { method: "DELETE" });
      toast.show("Deleted", r.message, "ok");
      load();
    } catch (e) {
      toast.show("WARNING", (e as Error).message, "warn");
    }
  }

  async function template() {
    if (
      !(await dlg.confirm({
        title: "TEMPLATE EXCEL",
        ok: "YES",
        message:
          "ต้องการสร้างไฟล์ Template สำหรับนำเข้าผู้ใช้และสิทธิ์ใช่หรือไม่?\n\n• ไฟล์มีชีท USERS และ PERMISSIONS พร้อมชีทวิธีกรอก และรายการรหัสระบบ / รหัสคลัง\n• กรอกข้อมูลแล้วนำเข้าด้วยปุ่ม IMPORT USER / PERMISSION",
      }))
    )
      return;
    download("/users/template")
      .then((f) => toast.show("Template", `สร้างไฟล์ Template แล้ว\n${f}`, "ok"))
      .catch((e) => toast.show("ERROR", e.message, "error"));
  }

  async function doImport(file: File) {
    setBusy(true);
    try {
      setPreview(await upload<ImportPreview>("/users/import", file));
    } catch (e) {
      toast.show("ERROR", (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (!users || !can) return <Loading />;
  const online = users.filter((u) => u.isOnline && !u.isLocked).length;
  const locked = users.filter((u) => u.isLocked).length;

  return (
    <PageBody>
      <PageHeader
        icon="/icons/management.png"
        title="USER ACCOUNTS"
        subtitle="View, add, edit and delete users and set the permissions of every system"
        actions={
          <>
            <ActionMenu
              caption={["USERS", "LOG · ADD"]}
              fab={
                <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="9" cy="8" r="3.5" />
                  <path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5a6.5 6.5 0 0 1 3 5.5" />
                </svg>
              }
              fabColor="linear-gradient(145deg, #8b6fd6, #6750a4)"
              label="เมนูผู้ใช้"
              actions={[
                ...(can.contact
                  ? [{ key: "alert", title: "ALERT CONTACT", detail: "ผู้ติดต่อ Admin ที่แสดงให้ผู้ใช้ที่ยังไม่ได้กำหนดคลังสแกน / ไม่มีสิทธิ์ เห็นว่าต้องติดต่อใคร", color: "#dc2626", icon: "alert" as const, onClick: () => editContacts() }]
                  : []),
                ...(canLog ? [{ key: "log", title: "ACTIVITY LOG", detail: `ประวัติการใช้งานทุกระบบ (CIMS · MASTER DATA${pathAllowed("/edp/planning") ? " · EDP PLANNING" : ""} · USER MANAGEMENT): ใคร เพิ่ม / แก้ไข / ลบ / อัพเดท อะไร เมื่อไร เครื่องไหน`, color: "#0284c7", icon: "calendar" as const, onClick: () => setLogOpen(true) }] : []),
                ...(can.add ? [{ key: "add", title: "ADD USER", detail: "เพิ่มผู้ใช้ใหม่ กำหนดระดับ (Level) และสิทธิ์การใช้งานแต่ละหน้า", color: "#16a34a", icon: "user" as const, onClick: () => setEdit({ user: null }) }] : []),
              ]}
            />
            <ActionMenu
              caption={["EXCEL", "EXPORT · IMPORT"]}
              label="เมนู Excel ผู้ใช้"
              actions={[
                ...(can.import
                  ? [
                      { key: "template", title: "TEMPLATE EXCEL", detail: "ไฟล์ต้นแบบสำหรับนำเข้าผู้ใช้และสิทธิ์ (User / Permission)", color: "#7c3aed", icon: "template" as const, onClick: template },
                      { key: "import", title: busy ? "IMPORTING..." : "IMPORT USER / PERMISSION", detail: "นำเข้าผู้ใช้และสิทธิ์จากไฟล์ Excel (.xlsx) ตามรูปแบบ Template", color: "#0284c7", icon: "import" as const, busy, onClick: () => fileRef.current?.click() },
                    ]
                  : []),
                ...(can.edit ? [{ key: "card", title: "PRINT EMPLOYEE CARD", detail: "พิมพ์ / Export PDF บัตรพนักงาน (QR + ตำแหน่ง ฝ่าย แผนก หน่วยงาน) เลือกคนและจำนวนใบต่อ A4", color: "#16a34a", icon: "export" as const, onClick: () => setCardOpen(true) }] : []),
              ]}
            />
            {can.import && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) doImport(f);
                  }}
                />
                {preview && (
                  <ImportReview
                    preview={preview}
                    applyUrl="/users/import/apply"
                    warn={`การนำเข้าสิทธิ์มีผลทันทีกับผู้ใช้ทั้ง ${APP_NAME} และ CIMS`}
                    onClose={() => setPreview(null)}
                    onDone={() => {
                      setPreview(null);
                      load();
                    }}
                  />
                )}
              </>
            )}
          </>
        }
      />
      <EmployeeCardModal open={cardOpen} users={users ?? []} onClose={() => setCardOpen(false)} />

      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={key} onChange={setKey} placeholder="Search User ID, name, position, department or level..." className="min-w-[240px] flex-1" />
        <span className="rounded-full bg-primary px-3 py-1 text-xs font-extrabold text-white">{users.length.toLocaleString()} USERS</span>
        <span className="rounded-full bg-success px-3 py-1 text-xs font-extrabold text-white">{online.toLocaleString()} ONLINE</span>
        <span className="rounded-full bg-danger px-3 py-1 text-xs font-extrabold text-white">{locked.toLocaleString()} LOCKED</span>
        {can.edit && (
          <button type="button" onClick={() => setLocksOpen(true)} className={`rounded-full px-3 py-1 text-xs font-extrabold text-white ${locks.length ? "bg-warning" : "bg-ink-soft"}`} title="บัญชีที่ถูกล็อกชั่วคราวเพราะใส่รหัสผ่านผิดหลายครั้ง">
            🔓 LOGIN LOCKS ({locks.length})
          </button>
        )}
        {pathAllowed("/mfg/station") && (
          <button
            type="button"
            aria-pressed={stView}
            onClick={() => setStView((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs font-extrabold transition ${stView ? "bg-accent text-white" : "border border-accent text-accent hover:bg-accent-soft"}`}
            title="สลับตารางเป็นบัญชีเครื่องหน้างาน (แยกตาม ZONE)"
          >
            🖥 {stView ? "SHOW USERS" : "STATION ACCOUNTS"}
          </button>
        )}
      </div>

      {stView ? (
        <StationView query={key} />
      ) : list.length === 0 ? (
        <Empty>NO USER</Empty>
      ) : (
        <>
        {/* 🖥 Desktop: ตารางผู้ใช้ · 📱 Mobile: การ์ด (แบบเดิม) */}
        <Card className="hidden lg:block">
          <div className="max-h-[calc(100dvh-230px)] overflow-auto">
            <table className="data-table t-center um-table w-full">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>USER</th>
                  <th>LEVEL</th>
                  <th>STATUS</th>
                  <th className="max-[1440px]:hidden">POSITION / UNIT</th>
                  <th>SYSTEMS</th>
                  <th>SCAN STOCK</th>
                  <th className="max-[1180px]:hidden">LAST LOGIN</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {list.map((u, i) => {
                  const tone = LEVEL_TONE[u.level] ?? "var(--primary)";
                  return (
                    <tr key={u.userId} className={`um-row ${u.isLocked ? "is-locked" : ""}`} style={{ animationDelay: `${Math.min(i, 15) * 25}ms` }}>
                      <td className="um-user">
                        <div className="flex items-center gap-3">
                          <span className="relative shrink-0">
                            <span className="grid size-10 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: tone }}>
                              {u.initials}
                            </span>
                            <span className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-surface ${u.isLocked ? "bg-danger" : u.isOnline ? "bg-success" : "bg-[#bdbdbd]"}`} />
                          </span>
                          <span className="min-w-0">
                            <b className="block max-w-[220px] truncate text-[#1f2350]">{u.name}</b>
                            <span className="text-[11px] font-bold text-ink-soft">ID : {u.userId}</span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="whitespace-nowrap rounded-md px-2 py-0.5 text-[10.5px] font-extrabold text-white" style={{ background: tone }}>
                          {u.levelText}
                        </span>
                      </td>
                      <td>
                        <span className={`um-status ${u.isLocked ? "is-locked" : u.isOnline ? "is-on" : ""}`}>{u.statusText}</span>
                      </td>
                      <td className="text-xs font-semibold text-ink-soft max-[1440px]:hidden">
                        <div className="mx-auto max-w-[260px] truncate" title={u.subText}>
                          {u.subText}
                        </div>
                        <div className="mx-auto max-w-[260px] truncate" title={u.subText2}>
                          {u.subText2}
                        </div>
                      </td>
                      <td>
                        <PermChip n={u.permCount} />
                      </td>
                      <td className="text-xs">
                        {u.showScanChip && (
                          <div className={`mx-auto max-w-[180px] truncate font-extrabold ${u.scanNotSet ? "text-danger" : "text-success"}`} title={u.scanChipText}>
                            {u.scanChipText}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs font-semibold text-ink-soft max-[1180px]:hidden">{u.lastLoginText.replace(/^Last login\s*/i, "")}</td>
                      <td>
                        <div className="inline-flex items-center gap-1.5">
                          <RowAction kind="view" title="VIEW PERMISSION" active={perm?.userId === u.userId && perm.readOnly} onClick={() => setPerm(perm?.userId === u.userId && perm.readOnly ? null : { userId: u.userId, readOnly: true })} />
                          {can.edit && <RowAction kind="edit" title="EDIT USER" active={edit?.user?.userId === u.userId} onClick={() => setEdit(edit?.user?.userId === u.userId ? null : { user: u })} />}
                          {can.delete && <RowAction kind="delete" title="DELETE USER" onClick={() => remove(u)} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {list.map((u) => (
            <div key={u.userId} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-sm transition hover:shadow-md ${u.isLocked ? "border-danger/50 opacity-80" : "border-line/60"}`}>
              <div className="h-1.5" style={{ background: LEVEL_TONE[u.level] ?? "var(--primary)" }} />
              <div className="flex gap-3 p-4">
                <div className="relative">
                  <div className="grid h-12 w-12 place-items-center rounded-full text-base font-extrabold text-white" style={{ background: LEVEL_TONE[u.level] ?? "var(--primary)" }}>
                    {u.initials}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-surface ${u.isLocked ? "bg-danger" : u.isOnline ? "bg-success" : "bg-[#bdbdbd]"}`}
                    title={u.statusText}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-extrabold text-primary">{u.name}</div>
                  <div className="text-xs font-bold text-ink-soft">ID : {u.userId}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-white" style={{ background: LEVEL_TONE[u.level] ?? "var(--primary)" }}>
                      {u.levelText}
                    </span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${u.isLocked ? "bg-[#ffebee] text-danger" : u.isOnline ? "bg-[#e8f5e9] text-success" : "bg-surface-2 text-ink-soft"}`}>
                      {u.statusText}
                    </span>
                    <PermChip n={u.permCount} />
                  </div>
                </div>
              </div>
              <div className="grid gap-0.5 px-4 pb-2 text-xs font-semibold text-ink-soft">
                {u.subText && <div className="truncate">{u.subText}</div>}
                {u.subText2 && <div className="truncate">{u.subText2}</div>}
                <div className="truncate">{u.lastLoginText}</div>
                {u.showScanChip && <div className={`truncate font-extrabold ${u.scanNotSet ? "text-danger" : "text-success"}`}>{u.scanChipText}</div>}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-line/60 p-2">
                <RowAction kind="view" title="VIEW PERMISSION" active={perm?.userId === u.userId && perm.readOnly} onClick={() => setPerm(perm?.userId === u.userId && perm.readOnly ? null : { userId: u.userId, readOnly: true })} />
                {can.edit && <RowAction kind="edit" title="EDIT USER" active={edit?.user?.userId === u.userId} onClick={() => setEdit(edit?.user?.userId === u.userId ? null : { user: u })} />}
                {can.delete && (
                  <span className="ml-auto">
                    <RowAction kind="delete" title="DELETE USER" onClick={() => remove(u)} />
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
        </>
      )}

      {edit && (
        <UserEditModal
          user={edit.user}
          isSelf={!!edit.user && edit.user.userId.toLowerCase() === me.toLowerCase()}
          onClose={() => setEdit(null)}
          onSaved={async (m, id) => {
            const added = !edit.user;
            setEdit(null);
            toast.show(added ? "User added" : "Saved", m, "ok");
            load();
            if (
              added &&
              can.perms &&
              (await dlg.confirm({ title: "SET PERMISSION", ok: "SET PERMISSION", message: `เพิ่มผู้ใช้ ${id} แล้ว
ต้องการกำหนดสิทธิ์การใช้งานของผู้ใช้นี้ตอนนี้หรือไม่?

ยืนยัน = ไปหน้า ACCESS CONTROL และเปิดสิทธิ์ของ ${id}` }))
            )
              router.push(`/admin/access?user=${encodeURIComponent(id)}`);
          }}
        />
      )}
      {perm && (
        <PermissionModal
          userId={perm.userId}
          readOnly={perm.readOnly}
          canContact={can.contact}
          onClose={closePerm}
          onEditContacts={editContacts}
          onSaved={(m) => {
            // SAVE แล้วหน้าต่างเปิดค้างไว้ (ไม่ปิด-เปิดใหม่) · รายชื่ออัพเดทเบื้องหลัง
            toast.show("Saved", m, "ok");
            load();
          }}
        />
      )}
      {contact && (
        <ContactModal
          onClose={() => {
            contact(false);
            setContact(null);
          }}
          onSaved={(m) => {
            toast.show("Saved", m, "ok");
            contact(true);
            setContact(null);
          }}
        />
      )}
      {locksOpen && (
        <Modal open title={`🔓 LOGIN LOCKS (${locks.length})`} onClose={() => setLocksOpen(false)}>
          {locks.length === 0 ? (
            <Empty>ไม่มีบัญชีที่ถูกล็อกชั่วคราว</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {locks.map((l) => (
                <li key={l.userId} className="flex flex-wrap items-center gap-2 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">
                      {l.userId} <span className="font-semibold text-ink-soft">{l.name}</span>
                    </div>
                    <div className="text-xs text-ink-soft">
                      ผิด {l.fails} ครั้ง · ล็อกครั้งที่ {l.lockCount} · ถึง {new Date(l.lockedUntil + "Z").toLocaleString("th-TH", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}
                    </div>
                  </div>
                  <button type="button" onClick={() => unlock(l)} className="rounded-full bg-success px-3 py-1 text-xs font-extrabold text-white">
                    UNLOCK
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}
      {logOpen && (
        <Modal open size="xl" title="🕘 ACTIVITY LOG • ทุกระบบ" onClose={() => setLogOpen(false)}>
          <ActivityLogPage embedded />
        </Modal>
      )}
    </PageBody>
  );
}

// SYSTEMS column: how many systems the user can use, or a clear "not set" (permission editor = ACCESS CONTROL page)
function PermChip({ n }: { n: number }) {
  return n > 0 ? (
    <span className="whitespace-nowrap rounded-md bg-[#e8f5e9] px-2 py-0.5 text-[11px] font-extrabold text-success" title={`มีสิทธิ์ใช้งาน ${n} ระบบ`}>
      ✓ {n} SYSTEMS
    </span>
  ) : (
    <span className="whitespace-nowrap rounded-md bg-[#ffebee] px-2 py-0.5 text-[11px] font-extrabold text-danger" title="ยังไม่ได้กำหนดสิทธิ์ (กำหนดที่ ACCESS CONTROL)">
      ✕ NO PERMISSION
    </span>
  );
}
