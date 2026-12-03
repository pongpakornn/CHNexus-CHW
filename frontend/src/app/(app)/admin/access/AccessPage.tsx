"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RowAction } from "@/components/button-action/RowAction";
import { Card, Empty, Loading, PageBody, PageHeader, SearchBox } from "@/components/layout/Page";
import { useToast } from "@/components/notifications/Toasts";
import { api } from "@/lib/api";
import { useDebounced } from "@/lib/useDebounced";
import { ContactModal } from "../users/ContactModal";
import { GROUPS, PermissionModal } from "../users/PermissionModal";
import type { Can, User } from "../users/types";

// 🔑 ACCESS CONTROL: ตารางสิทธิ์จริงของผู้ใช้ทุกคน (แถว = ผู้ใช้ · คอลัมน์ = กลุ่มระบบ) · กด ✎ = กำหนดสิทธิ์ในหน้านี้ (PermissionModal แบบ inline)
//   ?user=<id> = เปิดหน้ากำหนดสิทธิ์ของผู้ใช้นั้นทันที (หลังเพิ่ม User ที่ USER ACCOUNTS)
type Acc = { userId: string; sysId: string; view: boolean; add: boolean; edit: boolean; del: boolean; approve: boolean };
const LEVEL_TONE: Record<number, string> = { 1: "var(--danger)", 2: "var(--accent)", 3: "var(--info)" };
const flags = (a: Acc) => [a.view && "VIEW", a.add && "ADD", a.edit && "EDIT", a.del && "DEL", a.approve && "APPROVE"].filter(Boolean).join(" · ");

export default function AccessPage() {
  const toast = useToast();
  const [data, setData] = useState<{ can: Can; users: User[] } | null>(null);
  const [acc, setAcc] = useState<{ stocks: string[]; rows: Acc[] } | null>(null);
  const [userId, setUserId] = useState("");
  const [key, setKey] = useState("");
  const q = useDebounced(key, 200).trim().toLowerCase();
  const [contact, setContact] = useState<((saved: boolean) => void) | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, a] = await Promise.all([api<{ can: Can; users: User[] }>("/users"), api<{ stocks: string[]; rows: Acc[] }>("/users/access")]);
      setData(u);
      setAcc(a);
    } catch (e) {
      toast.show("ERROR", "โหลดตารางสิทธิ์ไม่สำเร็จ\n" + (e as Error).message, "error");
    }
  }, [toast]);
  useEffect(() => {
    const t = setTimeout(() => {
      load();
      const u = new URLSearchParams(window.location.search).get("user");
      if (u) setUserId(u);
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const back = useCallback(() => {
    setUserId("");
    window.history.replaceState(null, "", "/admin/access");
  }, []);

  // สิทธิ์ของแต่ละคน แยกตามกลุ่มระบบ (สิทธิ์คลัง = SystemID เป็นรหัสคลัง)
  const byUser = useMemo(() => {
    const stocks = new Set((acc?.stocks ?? []).map((s) => s.toLowerCase()));
    const groupOf = (id: string) => (stocks.has(id.toLowerCase()) ? "STOCK" : (GROUPS.find((g) => g.ids?.some((x) => x.toLowerCase() === id.toLowerCase()))?.key ?? "OTHER"));
    const m = new Map<string, Map<string, Acc[]>>();
    for (const r of acc?.rows ?? []) {
      const u = r.userId.toLowerCase();
      if (!m.has(u)) m.set(u, new Map());
      const g = m.get(u)!;
      const k = groupOf(r.sysId);
      g.set(k, [...(g.get(k) ?? []), r]);
    }
    return m;
  }, [acc]);
  const cols = useMemo(() => GROUPS.filter((g) => g.key !== "OTHER" || [...byUser.values()].some((x) => x.has("OTHER"))), [byUser]);
  const users = useMemo(() => {
    const all = data?.users ?? [];
    if (!q) return all;
    const rank = (u: User) => (u.userId.toLowerCase() === q ? 0 : u.userId.toLowerCase().startsWith(q) || (u.name ?? "").toLowerCase().startsWith(q) ? 1 : 2);
    return all
      .filter((u) => [u.userId, u.name, u.position, u.department, u.section, u.division, u.levelText, u.statusText].some((v) => v && v.toLowerCase().includes(q)))
      .sort((x, y) => rank(x) - rank(y));
  }, [data, q]);

  if (!data || !acc) return <Loading />;
  const can = data.can.perms;
  const editing = userId && can;
  const online = data.users.filter((u) => u.isOnline && !u.isLocked).length;
  const locked = data.users.filter((u) => u.isLocked).length;
  return (
    <PageBody>
      <PageHeader
        icon="/icons/management.png"
        title="ACCESS CONTROL"
        subtitle={editing ? `กำหนดสิทธิ์ • ${userId}` : `USER MANAGEMENT • ${users.length} USER(S)`}
        actions={
          editing ? (
            <button type="button" className="pill-btn" onClick={back}>
              ← BACK TO TABLE
            </button>
          ) : undefined
        }
      />
      {editing ? (
        <PermissionModal
          key={userId}
          inline
          userId={userId}
          readOnly={false}
          canContact={data.can.contact}
          onClose={back}
          onEditContacts={() => new Promise<boolean>((resolve) => setContact(() => resolve))}
          onSaved={(m) => {
            toast.show("Saved", m, "ok");
            load();
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={key} onChange={setKey} placeholder="Search User ID, name, position, department or level..." className="min-w-[240px] flex-1" />
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-extrabold text-white">{data.users.length.toLocaleString()} USERS</span>
            <span className="rounded-full bg-success px-3 py-1 text-xs font-extrabold text-white">{online.toLocaleString()} ONLINE</span>
            <span className="rounded-full bg-danger px-3 py-1 text-xs font-extrabold text-white">{locked.toLocaleString()} LOCKED</span>
          </div>
          {users.length === 0 ? (
            <Empty>NO USER</Empty>
          ) : (
            <>
              <Card className="hidden lg:block">
                <div className="max-h-[calc(100dvh-230px)] overflow-auto">
                  <table data-stack className="data-table t-center um-table ac-table w-full">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th>USER</th>
                        <th>LEVEL</th>
                        <th>STATUS</th>
                        <th className="max-[1700px]:hidden">POSITION / UNIT</th>
                        {cols.map((g) => (
                          <th key={g.key} title={g.sub} className="ac-g" style={{ "--g": g.color } as React.CSSProperties}>
                            {g.title}
                          </th>
                        ))}
                        {can && <th>ACTION</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u, i) => {
                        const tone = LEVEL_TONE[u.level] ?? "var(--primary)";
                        const mine = byUser.get(u.userId.toLowerCase());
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
                            <td className="text-xs font-semibold text-ink-soft max-[1700px]:hidden">
                              <div className="mx-auto max-w-[260px] truncate" title={u.subText}>
                                {u.subText}
                              </div>
                              <div className="mx-auto max-w-[260px] truncate" title={u.subText2}>
                                {u.subText2}
                              </div>
                            </td>
                            {cols.map((g) => (
                              <td key={g.key}>
                                <GroupChip g={g} list={mine?.get(g.key) ?? []} />
                              </td>
                            ))}
                            {can && (
                              <td>
                                <RowAction kind="edit" title={`กำหนดสิทธิ์ ${u.userId}`} onClick={() => setUserId(u.userId)} />
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                {users.map((u) => {
                  const tone = LEVEL_TONE[u.level] ?? "var(--primary)";
                  const mine = byUser.get(u.userId.toLowerCase());
                  return (
                    <div key={u.userId} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-sm transition hover:shadow-md ${u.isLocked ? "border-danger/50 opacity-80" : "border-line/60"}`}>
                      <div className="h-1.5" style={{ background: tone }} />
                      <div className="flex gap-3 p-4">
                        <div className="relative">
                          <div className="grid h-12 w-12 place-items-center rounded-full text-base font-extrabold text-white" style={{ background: tone }}>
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
                            <span className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-white" style={{ background: tone }}>
                              {u.levelText}
                            </span>
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${u.isLocked ? "bg-[#ffebee] text-danger" : u.isOnline ? "bg-[#e8f5e9] text-success" : "bg-surface-2 text-ink-soft"}`}>
                              {u.statusText}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid gap-0.5 px-4 pb-2 text-xs font-semibold text-ink-soft">
                        {u.subText && <div className="truncate">{u.subText}</div>}
                        {u.subText2 && <div className="truncate">{u.subText2}</div>}
                      </div>
                      <div className="flex flex-wrap gap-1 px-4 pb-3">
                        {cols.map((g) => {
                          const list = mine?.get(g.key) ?? [];
                          return list.length ? (
                            <span key={g.key} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-ink-soft">
                              {g.title} <GroupChip g={g} list={list} />
                            </span>
                          ) : null;
                        })}
                      </div>
                      {can && (
                        <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-line/60 p-2">
                          <RowAction kind="edit" title={`กำหนดสิทธิ์ ${u.userId}`} onClick={() => setUserId(u.userId)} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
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
    </PageBody>
  );
}

// one permission-group chip (count + VIEW/EDIT)
function GroupChip({ g, list }: { g: (typeof GROUPS)[number]; list: Acc[] }) {
  if (list.length === 0) return <span className="text-ink-soft/50">—</span>;
  return (
    <span
      className="inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-extrabold"
      style={{ background: `color-mix(in srgb, ${g.color} 12%, transparent)`, color: g.color }}
      title={list.map((a) => `${a.sysId}: ${flags(a)}`).join("\n")}
    >
      ✓ {list.length} · {list.some((a) => a.add || a.edit || a.del || a.approve) ? "EDIT" : "VIEW"}
    </span>
  );
}
