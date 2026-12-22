"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { APP_NAME } from "@/lib/edition";
import { pathAllowed, SETUP_RIGHTS } from "@/lib/editionMenu";
import { allowed, findItem, menuOf, systemOf, type SystemKey } from "@/lib/menu";
import { Loading } from "@/components/layout/Page";
import { Icon } from "@/components/icons";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { MinReportAlert } from "@/components/notifications/MinReportAlert";
import { MinSignHost } from "@/components/notifications/MinSignHost";
import { MinSignAlert } from "@/components/notifications/MinSignAlert";
import { ProfileBubble } from "@/components/profile/ProfileBubble";
import { SupportButton } from "@/components/chat/SupportButton";
import { SupportChat } from "@/components/chat/SupportChat";
import { ChatFeed } from "@/components/chat/ChatFeed";
import { FitTables } from "@/components/tables/FitTables";
import { SidebarBrand, SidebarFooter, SidebarNav } from "@/components/sidebars/Sidebar";

// ชื่อหน้าบนแถบด้านบน + OPEN_PAGE ลง Activity Log ครั้งเดียวต่อการเปิดหน้า (อ่าน ?type= ของ Product Control ด้วย)
function PageTitle({ uid }: { uid?: string }) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const title = findItem(path, "?" + search)?.title;
  const logged = useRef("");
  useEffect(() => {
    const k = `${uid}|${path}?${search}`;
    if (!title || !uid || logged.current === k) return;
    logged.current = k;
    api("/log/page", { method: "POST", body: { title } }).catch(() => {});
  }, [path, search, title, uid]);
  return <h1 className="truncate text-base font-extrabold uppercase tracking-wide text-primary md:text-lg">{title ?? APP_NAME}</h1>;
}

// CHW edition: a page outside the allow list (typed address, old link) goes to /systems; nothing of it is drawn before that
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<FullLoading />}>
      <EditionGuard>
        <ShellFrame>{children}</ShellFrame>
      </EditionGuard>
    </Suspense>
  );
}
const FullLoading = () => (
  <div className="grid h-dvh place-items-center">
    <Loading />
  </div>
);
function EditionGuard({ children }: { children: React.ReactNode }) {
  const ok = pathAllowed(usePathname(), useSearchParams().toString());
  const router = useRouter();
  useEffect(() => {
    if (!ok) router.replace("/systems");
  }, [ok, router]);
  return ok ? children : <FullLoading />;
}

// 🧭 หน้าหลัก: Sidebar (กาง 260 / พับ 80 แบบเดิม) + แถบชื่อหน้า - จอเล็ก (มือถือ / แท็บเล็ต) = เมนูเลื่อนออกด้านซ้าย
//   Sidebar ตามระบบ: /cims = เมนู CIMS · /systems /master = เมนูหลัก (เลือกระบบ · MASTER DATA · USER MANAGEMENT)
//   /admin (ใช้ร่วมทุกระบบ) = คง Sidebar ของระบบที่กดมา
//   ปุ่มแฮมเบอร์เกอร์เคลื่อนไหว: เมนูเปิด = X · ปิด / พับ = สามขีด
function ShellFrame({ children }: { children: React.ReactNode }) {
  const { me, logout } = useAuth();
  const path = usePathname();
  const [open, setOpen] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [narrow, setNarrow] = useState(false); // จอมือถือ (< 768) = เมนูเลื่อนออกด้านซ้าย
  const [sys, setSys] = useState<SystemKey>(() => systemOf(path) ?? "root");
  const here = systemOf(path);
  if (here && here !== sys) setSys(here);
  const c = me?.can ?? {};
  const level1 = me?.userLevel === 1;
  // level1 = SYSTEM CONFIGURATION (Admin Level 1) · setupAny = SETUP CENTER (any setup right; same keys as its tiles)
  const can = { ...c, level1, setupAny: level1 || SETUP_RIGHTS.some((k) => !!c[k]) };
  const items = allowed(menuOf(sys), can);

  // หน้าต่างแคบกว่า 1500 -> พับ Sidebar ให้เหลือแต่ไอคอนเอง (เหมือน SidebarAutoWidth ของ WPF)
  useEffect(() => {
    const fit = () => {
      setOpen(window.innerWidth >= 1500);
      setNarrow(window.innerWidth < 768);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // เปลี่ยนหน้า = ปิดเมนูมือถือ (ปรับตอนวาด ไม่ต้องรอ effect)
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setMobile(false);
  }
  // เมนูเปิด (มือถือ: ลิ้นชักเปิด · จอใหญ่: กางอยู่) = ไอคอน X · ปิด / พับ = สามขีด
  const menuOpen = narrow ? mobile : open;

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Sidebar จอใหญ่: กล่องนอกเลื่อนกว้าง 80 <-> 260 ส่วนข้างในกว้าง 260 ตลอด (ซ่อนส่วนเกิน) = ไอคอนอยู่ที่เดิม ตัวหนังสือไม่ถูกบีบ */}
      <aside className="sb-panel hidden shrink-0 overflow-hidden bg-sidebar shadow-xl backdrop-blur md:flex" style={{ width: open ? 260 : 80 }}>
        <div className="flex h-full w-[260px] shrink-0 flex-col">
          <SidebarBrand compact={!open} system={sys === "cims" ? "CIMS" : sys === "edp" ? "EDP" : sys === "chem" ? "CHEM" : sys === "pc" ? "PC" : sys === "wof" ? "WOF" : sys === "mfg" ? "MES" : sys === "lg" ? "LOGISTICS" : sys === "mifc" ? "MIFC" : sys === "npi" ? "NPI" : undefined} />
          <Suspense>
            <SidebarNav items={items} compact={!open} onExpand={() => setOpen(true)} />
          </Suspense>
          <SidebarFooter compact={!open} />
        </div>
      </aside>

      {/* Sidebar มือถือ: เลื่อนเข้าจากซ้าย + พื้นหลังค่อยๆ มืด */}
      <div className={`fixed inset-0 z-50 md:hidden ${mobile ? "" : "pointer-events-none"}`} aria-hidden={!mobile} inert={!mobile}>
        <div className={`sb-dim absolute inset-0 bg-black/40 ${mobile ? "opacity-100" : "opacity-0"}`} onClick={() => setMobile(false)} />
        <aside className={`sb-drawer absolute inset-y-0 left-0 flex w-[260px] flex-col bg-sidebar shadow-2xl backdrop-blur ${mobile ? "translate-x-0" : "-translate-x-full"}`}>
          <SidebarBrand compact={false} system={sys === "cims" ? "CIMS" : sys === "edp" ? "EDP" : sys === "chem" ? "CHEM" : sys === "pc" ? "PC" : sys === "wof" ? "WOF" : sys === "mfg" ? "MES" : sys === "lg" ? "LOGISTICS" : sys === "mifc" ? "MIFC" : sys === "npi" ? "NPI" : undefined} />
          <Suspense>
            <SidebarNav items={items} compact={false} onNavigate={() => setMobile(false)} />
          </Suspense>
          <SidebarFooter compact={false} />
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* แถบบน z-48: เมนูแจ้งเตือน / Support กางทับปุ่มในหน้า (เมนูวงกลม z-40) ได้ · ต่ำกว่าเมนูมือถือ (50) และหน้าต่าง (90+) */}
        <header className="relative z-[48] flex h-[60px] shrink-0 items-center gap-3 border-b border-line bg-surface/95 px-3 text-ink md:px-5">
          <button
            type="button"
            onClick={() => (window.innerWidth < 768 ? setMobile((v) => !v) : setOpen((o) => !o))}
            className="menu-toggle"
            aria-label="เปิด/ปิดเมนู"
            aria-expanded={menuOpen}
          >
            <svg viewBox="0 0 32 32" aria-hidden>
              <path className="mt-line mt-line-tb" d="M27 10 13 10C10.8 10 9 8.2 9 6 9 3.5 10.8 2 13 2 15.2 2 17 3.8 17 6L17 26C17 28.2 18.8 30 21 30 23.2 30 25 28.2 25 26 25 23.8 23.2 22 21 22L7 22" />
              <path className="mt-line" d="M7 16 27 16" />
            </svg>
          </button>
          {/* ↩ กลับหน้าเลือกระบบ (ทุกหน้ายกเว้นหน้าเลือกระบบเอง) */}
          {path !== "/systems" && (
            <Link href="/systems" className="sys-back" aria-label="กลับหน้าเลือกระบบ" title="กลับหน้าเลือกระบบ (SELECT SYSTEM)">
              <svg viewBox="0 0 24 24" className="sys-back-ic" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m14 6-6 6 6 6" />
              </svg>
              <span className="sys-back-tx">SYSTEMS</span>
            </Link>
          )}
          <Suspense>
            <PageTitle uid={me?.userId} />
          </Suspense>
          <div className="ml-auto flex items-center gap-3">
            <SupportButton />
            <NotificationBell />
            <button type="button" onClick={logout} className="logout-btn" aria-label="Logout">
              <span className="logout-ico">
                <Icon name="logout" className="size-5" />
              </span>
              <span className="logout-txt">Logout</span>
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
        <FitTables />
      </div>
      <ProfileBubble />
      <SupportChat />
      <ChatFeed />
      <MinReportAlert />
      <MinSignAlert />
      <MinSignHost />
    </div>
  );
}
