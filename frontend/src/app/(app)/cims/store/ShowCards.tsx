"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { STOCK_TYPES, stockIcon, stockLineArt } from "@/lib/stockIcons";
import { StatusLamp } from "./StatusLamp";
import { STATUS_COLOR, cardTone, codeOf, type Product, type Stock } from "./types";

type Kind = "MAX" | "MIN" | "BOX" | "QTY" | "PCS";
type Stat = { kind: Kind; label: string; get: (p: Product) => string };

// ค่าบนการ์ดตามคอลัมน์ที่คลังเลือกแสดง เรียงแบบตาราง
function statsOf(s: Stock): Stat[] {
  const list: Stat[] = [];
  let box = false;
  const order = (s.columnOrder ?? "").split(",").map((x) => x.trim().toUpperCase());
  for (const k of [...order, "NO", "IMAGE", "CUSTOMER", "CODE", "PARTA", "PARTB", "PARTNO", "MODEL", "NAME", "MAXMIN", "QTY", "BOX", "COIL", "PCS", "REMARK"].filter((x, i, a) => x && a.indexOf(x) === i)) {
    if (k === "MAXMIN" && s.useMaxMin) list.push({ kind: "MAX", label: s.maxHeader, get: (p) => p.max }, { kind: "MIN", label: s.minHeader, get: (p) => p.min });
    else if (k === "QTY" && s.colQty) list.push({ kind: "QTY", label: s.qtyHeader, get: (p) => p.qty });
    else if ((k === "BOX" || k === "COIL") && (s.colStockBox || s.countCoil) && !box) {
      list.push({ kind: "BOX", label: s.boxHeader, get: (p) => p.stockBox });
      box = true;
    } else if (k === "PCS" && s.colStockPcs) list.push({ kind: "PCS", label: "STOCK (PCS)", get: (p) => p.stockPcs });
  }
  return list;
}

const num = (v: string) => Number((v ?? "").replace(/,/g, "")) || 0;
const IMG = "/images/store/";

// สี / ไอคอนของช่องตัวเลข: คลัง Material = ไอคอนม้วน Coil ลูกศรขึ้น / ลง + ตุ้มน้ำหนัก KG · คลังอื่น = ไอคอนเส้นสีตามช่อง
const TILE: Record<Kind, { color: string; soft: string }> = {
  MAX: { color: "#0552aa", soft: "#e8f0fc" },
  MIN: { color: "#10785c", soft: "#e6f5ef" },
  BOX: { color: "#6d4fd1", soft: "#f0ebfd" },
  QTY: { color: "#e46c12", soft: "#fff1e5" },
  PCS: { color: "#0e7490", soft: "#e4f6fa" },
};

function TileIcon({ kind, coil, unit }: { kind: Kind; coil: boolean; unit: string }) {
  const img = coil && kind === "MAX" ? "coil-max" : coil && kind === "MIN" ? "coil-min" : coil && kind === "BOX" ? "coil-stock" : kind === "QTY" && unit === "KG" ? "kg" : "";
  // eslint-disable-next-line @next/next/no-img-element
  if (img) return <img src={IMG + img + ".webp"} alt="" className="tile-ic h-[26px] w-[26px] shrink-0 object-contain" draggable={false} />;
  const d: Record<Kind, React.ReactNode> = {
    MAX: <path d="M4 17l6-6 4 4 6-7M14 8h6v6" />,
    MIN: <path d="M4 7l6 6 4-4 6 7M14 16h6v-6" />,
    BOX: (
      <>
        <path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
        <path d="M3.5 7.5L12 12l8.5-4.5M12 12v9M7.8 5.2l8.4 4.6" />
      </>
    ),
    QTY: (
      <>
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </>
    ),
    PCS: (
      <>
        <rect x="4" y="4" width="7" height="7" rx="1.5" />
        <rect x="13" y="4" width="7" height="7" rx="1.5" />
        <rect x="4" y="13" width="7" height="7" rx="1.5" />
        <rect x="13" y="13" width="7" height="7" rx="1.5" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" className="tile-ic h-[24px] w-[24px] shrink-0" fill="none" stroke={TILE[kind].color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d[kind]}
    </svg>
  );
}

// "MAX (COIL)" -> ["MAX", "(COIL)"]
const splitLabel = (l: string) => {
  const m = /^(.*?)\s*(\(.*\))$/.exec(l ?? "");
  return m ? [m[1], m[2]] : [l, ""];
};

type Look = {
  stats: Stat[];
  coil: boolean;
  pic: boolean;
  art: string;
  tint: string;
  unit: string;
  basis: Kind | null;
  width: number;
  title: (p: Product) => string;
  custLine: boolean;
  pdLine: boolean;
  sub: (p: Product) => string;
  useMaxMin: boolean;
  colName: boolean;
};

// หน้าตาการ์ดตามประเภทคลัง (STOCK TYPE) - ภาพใหญ่ = ไอคอนประเภทคลังไล่สีประจำคลัง (แบบการ์ดคลังหน้า Store) · Material = ไอคอนช่องเป็นม้วน Coil
function lookOf(s: Stock): Look {
  const stats = statsOf(s);
  const coil = s.stockType === "MATERIAL" || (!s.stockType && s.countCoil);
  const [typeIcon, tint] = stockIcon(s.code, 0, s.stockType);
  const type = STOCK_TYPES.find((t) => t.value === s.stockType);
  const unit = (s.unitDisplay ?? "").replace(/\./g, "").trim().toUpperCase();
  const basis = !s.useMaxMin ? null : ["COIL", "BOX"].includes(s.maxMinBasis) && stats.some((x) => x.kind === "BOX") ? "BOX" : s.maxMinBasis === "PCS" && stats.some((x) => x.kind === "PCS") ? "PCS" : "QTY";
  return {
    stats,
    coil,
    pic: s.cardStyle === "IMAGE",
    art: stockLineArt(s.code, s.stockType) ?? type?.icon ?? typeIcon,
    tint,
    unit,
    basis,
    width: Math.max(440, stats.length * 118 + 40),
    title: (p) => (s.colPartNo ? p.partNo : s.colCode ? codeOf(p) : s.colPartA ? p.partA : s.colPartB ? p.partB : codeOf(p)),
    custLine: s.colCustomer && s.groupBy !== "CUSTOMER",
    pdLine: s.colCode && s.colPartNo, // หัวข้อใหญ่เป็น PART NO -> PART A (ถ้าคลังแสดง PART A) หรือ PD CODE แสดงบรรทัดแยก
    sub: (p) => (s.colPartA && p.partA ? p.partA : codeOf(p)),
    useMaxMin: s.useMaxMin,
    colName: s.colName,
  };
}

// 📊 แถบระดับสต็อก: ยอดคงเหลือเทียบ MAX + ขีด MIN (หน่วยเดียวกับ MAX-MIN ของคลัง)
function Gauge({ p, look, compact }: { p: Product; look: Look; compact: boolean }) {
  const max = num(p.max);
  if (!look.basis || max <= 0) return null;
  const st = look.stats.find((x) => x.kind === look.basis);
  const cur = num(st ? st.get(p) : p.qty);
  const min = num(p.min);
  const pct = Math.min(100, (cur / max) * 100);
  const c = STATUS_COLOR(p.stockStatus);
  return (
    <div className={`mt-2 ${compact ? "pr-[78px]" : "pr-[118px]"}`} title={`STOCK ${cur.toLocaleString()} / MIN ${min.toLocaleString()} / MAX ${max.toLocaleString()}`}>
      <div className="relative h-2 overflow-hidden rounded-full bg-[#eef0f6]">
        <div className="gauge-fill absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(pct, cur > 0 ? 3 : 0)}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${c} 55%, white), ${c})` }} />
        {min > 0 && min < max && <span className="absolute inset-y-0 w-0.5 bg-[#2d2a32]/45" style={{ left: `${(min / max) * 100}%` }} />}
      </div>
      <div className="mt-0.5 flex justify-between text-[9.5px] font-bold tracking-wide text-[#8a8490]">
        <span>STOCK {Math.round(pct)}%</span>
        <span>MIN {p.min || "0"} · MAX {p.max}</span>
      </div>
    </div>
  );
}

// 🃏 การ์ดสินค้า 1 ใบ (memo: เลื่อนแถบแล้วการ์ดเดิมไม่วาดใหม่)
// width = กว้างตามจอ (มือถือแคบกว่าการ์ดปกติ -> ย่อพอดีจอ) · compact = ภาพเล็กลงให้ชื่อสินค้ามีที่
const ShowCard = memo(function ShowCard({ p, look, width }: { p: Product; look: Look; width: number }) {
  const compact = width < 400;
  const tone = cardTone(p.stockStatus);
  const photo = look.pic && p.imageUrl;
  return (
    <div
      className="show-card relative flex h-[244px] shrink-0 flex-col overflow-hidden rounded-[22px] p-4"
      style={{
        width,
        // พื้นขาว + แสงจาง ๆ สีสถานะที่มุมขวาบน (ใต้สัญญาณไฟ) + แถบสีสถานะด้านบน
        background: `radial-gradient(90% 75% at 100% 0%, color-mix(in srgb, ${tone.line} 11%, transparent), transparent 70%), #ffffff`,
        borderColor: "#e7e4ef",
        "--tone": tone.line,
      } as React.CSSProperties}
    >
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${tone.line}, color-mix(in srgb, ${tone.line} 35%, white))` }} />
      {/* ภาพประจำการ์ด: รูปสินค้า (แบบ IMAGE) หรือภาพตามประเภทคลัง */}
      <div className={`show-art pointer-events-none absolute right-3 grid place-items-center ${compact ? "top-8 size-[72px] [&>*]:!size-[68px]" : "top-6 size-[112px]"}`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imageUrl!} alt="" loading="lazy" decoding="async" className="h-[104px] w-[104px] rounded-2xl bg-white object-contain p-1 shadow-[0_8px_20px_-12px_rgb(60_40_120/0.5)]" draggable={false} />
        ) : (
          <span
            aria-hidden
            className="h-[100px] w-[100px] opacity-85"
            style={{
              background: `linear-gradient(145deg, color-mix(in srgb, ${look.tint} 55%, white), ${look.tint})`,
              WebkitMask: `url(${look.art}) center / contain no-repeat`,
              mask: `url(${look.art}) center / contain no-repeat`,
              filter: `drop-shadow(0 8px 10px color-mix(in srgb, ${look.tint} 35%, transparent))`,
            }}
          />
        )}
      </div>
      {look.useMaxMin && <StatusLamp status={p.stockStatus} size={22} className="!absolute right-3 top-3 z-[1]" />}

      <div className={`relative min-w-0 ${compact ? "pr-[80px]" : "pr-[118px]"}`}>
        <div className="flex items-center gap-1.5">
          <span className="max-w-[45%] truncate rounded-full bg-[#4c8df6] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-[0_4px_10px_-6px_#4c8df6]">{p.groupKey || "-"}</span>
          {look.useMaxMin && (
            <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black tracking-wide text-white" style={{ background: tone.line, boxShadow: `0 4px 10px -6px ${tone.line}` }}>
              {tone.label}
            </span>
          )}
        </div>
        {look.custLine && <div className="mt-1 truncate text-[11px] font-bold text-[#6f6976]">{p.customer}</div>}
        {look.pdLine && <div className="mt-1 truncate text-[12px] font-bold text-accent">{look.sub(p)}</div>}
        <div className="mt-1 truncate text-[22px] font-black leading-tight text-[#1e2a5a]">{look.title(p) || "-"}</div>
        {look.colName && <div className="truncate text-[13px] font-semibold text-[#6f7590]">{p.partName}</div>}
      </div>
      <Gauge p={p} look={look} compact={compact} />

      {look.stats.length > 0 && (
        <div className={`mt-auto grid pt-2 ${compact ? "gap-1.5" : "gap-2"}`} style={{ gridTemplateColumns: `repeat(${look.stats.length}, minmax(0, 1fr))` }}>
          {look.stats.map((st) => {
            const [main, sub] = splitLabel(st.label);
            const t = TILE[st.kind];
            return (
              <div
                key={st.kind}
                className={`show-tile flex min-w-0 flex-col items-center rounded-[14px] pb-2 pt-2 ${compact ? "px-1" : "px-2"}`}
                style={{ background: `linear-gradient(180deg, #ffffff, ${t.soft})`, border: `1px solid color-mix(in srgb, ${t.color} 14%, transparent)` }}
              >
                <div className={`flex max-w-full items-center justify-center ${compact ? "flex-col gap-0.5" : "gap-1.5"}`}>
                  <TileIcon kind={st.kind} coil={look.coil} unit={look.unit} />
                  <span className="flex min-w-0 flex-col text-center text-[10.5px] font-extrabold leading-[1.15]" style={{ color: t.color }} title={st.label}>
                    <span className="truncate">{main}</span>
                    {sub && <span className="truncate text-[9px] font-bold opacity-75">{sub}</span>}
                  </span>
                </div>
                <div className={`mt-1.5 w-full truncate text-center font-black tabular-nums leading-none ${compact ? "text-[15px]" : "text-[21px]"}`} style={{ color: t.color }}>
                  {st.get(p) || "-"}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

// 🃏 แถบการ์ดสินค้าเลื่อนซ้ายวน (SHOW CARD): วางการ์ดพอเต็มความกว้าง + 1 ใบ ใบซ้ายสุดพ้นขอบ -> ต่อท้ายด้วยสินค้าถัดไป
//    วนครบทุกสินค้า · สินค้าน้อยจนแสดงครบในแถบเดียว = หยุดนิ่ง · ความเร็ว = SPEED x 2.5
//    เมาส์ชี้ = ค่อย ๆ ชะลอจนหยุด (ออก = ค่อย ๆ เร่งกลับ) · พ้นจอ / แท็บซ่อน = ไม่คำนวณ (ไม่กินเครื่องตอนทำงานอื่น)
export const ShowCards = memo(function ShowCards({ rows, stock: s, speed }: { rows: Product[]; stock: Stock; speed: number }) {
  const look = useMemo(() => lookOf(s), [s]);

  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const shift = useRef(0);
  const hover = useRef(false);
  const visible = useRef(true);
  const startRef = useRef(0);
  const [start, setStart] = useState(0);
  const [w, setW] = useState(0);
  // search / filter changed the product list -> strip starts again from the first card, fully in view
  //   (a realtime refresh of the same products keeps the strip moving where it is)
  const sig = useMemo(() => rows.map((r) => r.partId).join(","), [rows]);
  const [prevSig, setPrevSig] = useState(sig);
  if (sig !== prevSig) {
    setPrevSig(sig);
    setStart(0);
  }
  useLayoutEffect(() => {
    shift.current = 0;
    startRef.current = 0;
    if (track.current) track.current.style.transform = "translate3d(0,0,0)";
  }, [sig]);
  // กว้างการ์ด: ปกติตามจำนวนช่อง · จอแคบ = พอดีความกว้างแถบ
  const cardW = w > 0 ? Math.min(look.width, Math.max(260, Math.floor(w) - 8)) : look.width;
  const slot = cardW + 14;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting));
    ro.observe(el);
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const still = rows.length * slot <= w;
  const count = still ? rows.length : Math.min(rows.length + 1, Math.ceil(w / slot) + 1);

  useEffect(() => {
    if (still) return;
    let raf = 0;
    let last = performance.now();
    let vel = 1; // 0..1 ของความเร็วเต็ม (ไว้ชะลอ / เร่งแบบนุ่ม ๆ)
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (visible.current) {
        vel += ((hover.current ? 0 : 1) - vel) * Math.min(1, dt * 5);
        if (vel > 0.002) {
          shift.current -= speed * 2.5 * vel * dt;
          if (shift.current <= -slot) {
            shift.current += slot;
            startRef.current = (startRef.current + 1) % rows.length;
            setStart(startRef.current); // ย้ายใบซ้ายสุดไปต่อท้าย (ตั้งตำแหน่งหลังวาดใหม่)
          } else if (track.current) track.current.style.transform = `translate3d(${shift.current}px,0,0)`;
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [still, speed, slot, rows.length]);

  useLayoutEffect(() => {
    if (track.current) track.current.style.transform = `translate3d(${still ? 0 : shift.current}px,0,0)`;
  }, [start, still]);

  const items = Array.from({ length: count }, (_, i) => ({ n: start + i, p: rows[(start + i) % rows.length] }));

  return (
    <div
      ref={wrap}
      className="show-strip relative h-[262px] overflow-hidden"
      onPointerEnter={(e) => e.pointerType === "mouse" && (hover.current = true)}
      onPointerLeave={() => (hover.current = false)}
    >
      <div ref={track} className="absolute top-2 flex gap-[14px] will-change-transform">
        {items.map(({ n, p }) => (
          <ShowCard key={n} p={p} look={look} width={cardW} />
        ))}
      </div>
    </div>
  );
});
