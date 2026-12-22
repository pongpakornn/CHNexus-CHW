"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { api } from "@/lib/api";
import { editionNotices } from "@/lib/editionMenu";
import { fadeUp } from "@/lib/motion";
import { useLive } from "@/lib/live";
import { NOTIFY_REFRESH, openChat, openSupport } from "@/lib/support";
import { wofHref } from "@/lib/pcwof";
import { openMinHistory, openMinSign } from "@/lib/minSign";
import { openNpiSign } from "@/lib/npiSign";
import { Icon, type IconName } from "@/components/icons";
import { SlideDetail, SlideMenu, SlideRow, type Tone } from "@/components/menus/SlideMenu";

// 🔔 กระดิ่งมุมขวาบน: สินค้าต่ำกว่า MIN / MIN REPORT รอรายงาน / ✍ รอลงลายเซ็น / PR รออนุมัติ / NOT DEDUCTED (ข้อมูลจริงตามสิทธิ์) - กดแล้วเมนูสไลด์ลงมา
type Row = { label: string; sub?: string; count: number; href: string };
type Item = { key: string; tone: Tone; title: string; count: number; detail: string; rows: Row[] };
type Data = { total: number; items: Item[]; time: string };

const ICON: Record<string, IconName> = { MIN: "triangle", MINREPORT: "document", MINSIGN: "pencil", WOFSIGN: "pencil", NPISIGN: "pencil", NPIDONE: "docCheck", PR: "docCheck", DEDUCT: "sync", SUPPORT: "chat", CHAT: "chat", OEE: "trendUp" };
const POLL_MS = 30000;

export function NotificationBell() {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<Data>("/notifications").then((d) => setData({ ...d, items: editionNotices(d.items) })).catch(() => {});
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    // มีข้อความใหม่ / ส่งแล้ว / อ่านแล้ว = โหลดใหม่ทันที
    window.addEventListener(NOTIFY_REFRESH, load);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener(NOTIFY_REFRESH, load);
    };
  }, [load]);
  useLive(["minreport", "pcwof"], load); // มีรายการค้าง MIN ใหม่ / รายงานแล้ว = ตัวเลขอัพเดททันที
  // npi events: refetch at most once per 2 s (trailing)
  const npiT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const npiSoon = useCallback(() => {
    if (!npiT.current) npiT.current = setTimeout(() => ((npiT.current = null), load()), 2000);
  }, [load]);
  useEffect(() => () => { if (npiT.current) clearTimeout(npiT.current); }, []);
  useLive(["npi"], npiSoon);

  // ปิดเมื่อกดนอกกล่อง / Esc
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    // #support:ID = เปิดแชทแจ้ง Admin ที่เรื่องนั้น
    if (href.startsWith("#support")) return openSupport(Number(href.split(":")[1]) || undefined);
    if (href.startsWith("#chat:")) return openChat(href.slice(6));
    // #minsign:ID = เปิดเอกสาร MIN REPORT ใบนั้นให้ลงลายเซ็น
    if (href.startsWith("#minsign:")) return openMinSign(Number(href.slice(9)));
    if (href.startsWith("#npisign:")) return openNpiSign(Number(href.slice(9))); // NPI task review / decision
    if (href.startsWith("#wofsign:")) {
      const [pid, m, sq] = href.slice(9).split(":"); // #wofsign:planId:yyyy-MM[:seq]
      return router.push(wofHref(Number(pid), m, Number(sq) || undefined));
    } // WORK ORDER FOLLOW sheet
    router.push(href);
  };
  const total = data?.items.reduce((s, i) => s + i.count, 0) ?? 0;
  const msgs = (data?.items ?? []).filter((n) => n.key === "CHAT" || n.key === "SUPPORT").flatMap((n) => n.rows.map((r, i) => ({ ...r, key: `${n.key}${r.href}#${i}` })));

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="bell-btn"
        onClick={() => {
          if (!open) load();
          setOpen((o) => !o);
        }}
        aria-label={total ? `การแจ้งเตือน ${total} รายการ` : "การแจ้งเตือน"}
        aria-expanded={open}
      >
        <Icon name="bell" className="size-5" />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[10px] font-extrabold text-white ring-2 ring-surface">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="menu-pop glass-panel absolute right-0 top-[52px] z-50 max-h-[calc(100dvh-80px)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain p-2">
          <div className="flex items-baseline justify-between gap-6 px-2.5 pb-1.5 pt-1">
            {data && <div className="text-[11px] font-semibold text-ink-soft">อัพเดท {data.time}</div>}
            <div className="ml-auto text-sm font-extrabold text-ink">การแจ้งเตือน</div>
          </div>
          {/* แสดงเฉพาะเรื่องที่ยังค้างของเรา (เคลียร์แล้ว = หายไปเอง) · เอกสารที่ลงนามแล้วดูย้อนหลังได้ที่ปุ่มนี้ */}
          <button
            type="button"
            className="bell-hist"
            onClick={() => {
              setOpen(false);
              openMinHistory();
            }}
          >
            <Icon name="document" className="size-4" />
            <span>
              ประวัติ MIN REPORT ของฉัน
              <small>รอฉันเซ็น · ลงนามครบแล้ว (ย้อนหลัง)</small>
            </span>
          </button>
          {/* 💬 ข้อความแชทล่าสุด: ชื่อผู้ส่ง + ตัวอย่างข้อความ (ตัดคำ) · ไล่เข้ามาทีละแถว (ลดการเคลื่อนไหว = จางอย่างเดียว) */}
          {msgs.length > 0 && (
            <ul className="mb-1 space-y-0.5 px-0.5">
              {msgs.map((m, i) => (
                <motion.li key={m.key} variants={fadeUp} initial="hidden" animate="show" custom={i}>
                  <button type="button" onClick={() => go(m.href)} className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-black/5 active:scale-[0.98]">
                    <Icon name="chat" className="mt-0.5 size-4 shrink-0 text-info" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-ink">{m.label}</span>
                      {m.sub && <span className="block truncate text-[11px] font-semibold text-ink-soft/80">{m.sub}</span>}
                    </span>
                    {m.count > 1 && <span className="shrink-0 rounded-full bg-danger px-1.5 text-[10px] font-extrabold text-white">{m.count}</span>}
                  </button>
                </motion.li>
              ))}
            </ul>
          )}
          <SlideMenu
            side="right"
            empty="ไม่มีเรื่องที่ต้องจัดการ"
            items={(data?.items ?? []).map((n) => ({
              key: n.key,
              icon: ICON[n.key] ?? "bell",
              label: n.title,
              tone: n.tone,
              badge: n.count,
              hint: n.detail,
              detail: (
                <SlideDetail side="right">
                  {n.rows.map((r) => (
                    <SlideRow key={r.label} title={r.label} sub={r.sub} value={r.count ? r.count.toLocaleString() : undefined} onClick={() => go(r.href)} />
                  ))}
                </SlideDetail>
              ),
            }))}
          />
        </div>
      )}
    </div>
  );
}
