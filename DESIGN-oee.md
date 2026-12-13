# DESIGN - OEE - Real Time (3 pages, light theme, CHR-Nexus house style)
Source: PLAN-oee-realtime.md (API), StockIntelPage.tsx:313-508 (skeleton), IntelCharts.tsx, IntelPanel.tsx (Panel :18, KpiCard :118), Reveal.tsx. Not new look: copy Stock Intel.

## 0. Shared rules
- Tokens only (globals.css:5-26): --bg #f4f6f9, --ink #1a1c1e, --ink-soft #5f5b66, --line #e3e1e8, --accent #6750a4, --success #2e7d32, --danger #c62828, --warning #ef6c00, --ease-drop. Chart blue = BLUE/PAL from IntelCharts.tsx:15-17. Card = Panel (rounded-22, hover lift). No new hex except the stop map below.
- Type: page title PageHeader; panel title 14px/800 UPPERCASE; KPI value 28px/800 tabular-nums; label 11px/800 UPPERCASE tracking-wider; body 13px; Thai min 13px. Spacing 4/8/12/16; gap-4 grid-cols-12 (lg), gap-3 KPI row.
- Shell: `<LiveReveal><PageBody><PageHeader icon subtitle/>` then filter Card, then content. Sections = `<Reveal i={0|1}>` (replay on scroll back up, as Stock Intel). Sidebar (menu.ts:249, add 2): DASHBOARD /icons/DashboardChart.png | MACHINE RESULT /icons/64engine_motorFF.png | GROUP MONITOR /icons/Capacity.png (Dashboard.png stays for none; swap if user dislikes). Launcher label "OEE - Real Time".
- Number format: % 1 decimal, pcs thousands sep, time h:mm:ss. OEE tone: >=85 success, 60-84.9 warning, <60 danger (text + icon, not color alone). P>100% shows chip "CT ผิด?" (warning).
- Live: useLive(["oee"], reload, 30000) (same as StockIntelPage.tsx:178). Refetch silently (no skeleton after first load), keep previous data, replace only changed items by key; never replay Reveal on refetch (`live` prop / LiveReveal), never reset scroll/focus/drawer/selection.
- Lag badge in PageHeader subtitle right: "อัพเดท {lagSec} วินาทีที่แล้ว" (dot success <5s, warning 5-30s, danger >30s). >30s also shows STALE banner (below).
- Perf: animate transform/opacity/clip-path only; no backdrop-blur on cards/sticky/page; memo(Card) with custom equality on the machine item; stable key = machine.key; timers: one shared 1s ticker (context) that pauses when document.hidden or card off-screen (IntersectionObserver); no infinite animations (the RUN lamp is static, a 1-shot 0.6s pulse ring only when state changes); 24 machines max, no virtualization needed.

## 1. Stop-code colors (one const map `STOP`, frontend/src/lib/oee.ts; ignore stop_map.COLOR_ON)
0 RUN success #2e7d32 | 1 BREAK DOWN danger #c62828 | 2 SET UP warning #ef6c00 | 3 QUALITY accent #6750a4 | 4 PM blue #2563eb | 5 MATERIAL #d4a017 (amber) | 6 TOOLING #0e7490 (teal) | 7 METHOD #8b5cf6 | 8-14 other #a1a1aa dashed-stripe | 15 PLAN DOWNTIME #94a3b8 | 16 NO INPUT #cbd5e1 | 17 BREAK TIME #94a3b8 + diagonal hatch | 18 POWER OFF #475569.
Excluded-from-A codes (15,17,18) use gray + hatch so "loss" colors pop. Every segment has title "ชื่อ · h:mm:ss" and legend chips; color never the only cue (legend + tooltip + Thai name). Text on color >=4.5:1 (white on all except 5/16: ink).
State chip: RUN (success), STOP (danger tone from lastCode color), IDLE (gray). Labels: "เดินเครื่อง" / "หยุด" / "ไม่มีงาน".

## 2. DASHBOARD /oee/dashboard
Header icon DashboardChart. Filter Card: DateRange (default last 7 days; presets วันนี้ / 7 วัน / 30 วัน), GROUP chips (ALL, PRESS 1, PRESS 2 / PIPE, ASSY; aria-pressed), MACHINE ComboBox (ALL MACHINES). Filters in URL query (setQ). View switch under filters: segmented pill OVERVIEW | IMPROVE | NG (ของเสีย) | OK (ของดี), role=tablist, arrows move, content cross-fades 0.45s ease-drop (as Stock Intel tabs).
KPI row (6, grid-cols-2 md:3 xl:6, KpiCard with spark from trend): OEE, AVAILABILITY, PERFORMANCE, QUALITY, OK/NG PCS (value=ok, hint "NG x · y%"), LOSS TIME (lossSec as h:mm). Click KPI = focus its section (like focusTable).
OVERVIEW: [col-5 Rings A/P/Q (3 rings, values vs 100) + center OEE via Gauge beside on lg; ring = glanceable parts of a product] [col-7 AreaChart trend: series OEE, A, P, Q by day (continuous time -> area)] [col-4 Donut loss time by stop code, STOP colors, center = lossSec] [col-8 Bullets byMachine: OEE vs 85% target bar, sorted worst first (target comparison)] [col-12 Heatmap machine x hour: reuse Heatmap needs {dow,hour,n}; use dow=machine index, n=loss sec; needs hourly data not in API -> OPEN QUESTION, ship without, hide panel].
IMPROVE: [col-8 BarList of improve[] level=machine ranked worst first, each row shows Thai reason text + topLoss chip in STOP color] [col-4 Tabs GROUP | MACHINE | JOB filter on the same list] [col-6 Lollipop loss Pareto by code (sec, sorted desc, cumulative % line label)] [col-6 PairBars byGroup: OEE vs target] [col-12 table (Panel table prop) all machines: OEE A P Q pcs NG% loss].
NG (ของเสีย): [col-8 Columns ng.trend by day, clickable day] [col-4 Donut ng.byCode, PAL colors] [col-6 BarList ng.byMachine] [col-6 BarList ng.byJob (W/O + part)] [col-12 StackBars job x NG code only if byJob has >1 code, else skip]. KPI row in this view swaps to: NG PCS, NG %, TOP REASON, TOP MACHINE, TOP JOB.
OK (ของดี): [col-8 Columns ok.trend] [col-4 Donut ok.byMachine top 6 + others] [col-6 BarList ok.byJob] [col-6 BarList ok.byPart] [col-12 Treemap ok.byPart (share of output)].
Drill: every bar/slice/day/row onPick -> right Drawer (copy PartDrawer.tsx: slides in transform, bottom sheet on phone, Esc closes, focus trap, returns focus). Calls api/oee/drill?kind=ng|ok|loss&key&from&to. Content: title (e.g. "NG - SCRATCH"), summary chips (rows, qty/sec), DarkGray table (TH from IntelPanel.tsx:53): TIME, MACHINE, W/O, PART, REASON, QTY/SEC; phone = cards. Footer "แสดงสูงสุด 500 รายการ" when rows=500. Drawer states: loading skeleton rows, empty "ไม่พบรายการ", error w/ RETRY.
Hours-heatmap, Excel/PDF export: out of scope v1 (Excel button may reuse existing pattern later).

## 3. MACHINE RESULT /oee/machine
Header icon 64engine_motorFF. Row: ComboBox MACHINE (grouped by group name via GroupRow; remembers last in URL ?m=), DATE + SHIFT segmented (DAY 08-20 | NIGHT 20-08; default current; past date = "ย้อนหลัง" chip, no live ticking).
Layout lg grid-cols-12 gap-4 (phone 1 col, order below):
a) col-12 HERO card: left state lamp 56px circle (STOP color, static) + state chip + name; big timer "{h:mm:ss}" = now - since, caption "ตั้งแต่ HH:mm · {lastName}"; right 4 mini rings A P Q OEE (Rings compact). Left edge 6px colored bar.
b) col-5 JOB card: W/O, PART NO + name, CT sec, operator; TARGET / ACTUAL / DIFF (diff colored success >=0, danger <0, with sign) + progress bar (transform scaleX) + REMAIN = (target-actual)*CT as h:mm. No job: "ไม่มีงานที่กำลังผลิต".
c) col-7 HOURLY Columns (plan vs actual per hour of shift, current hour highlighted, future hours plan-only lighter); Panel table prop gives table view.
d) col-12 SHIFT TIMELINE strip: single 28px bar 12h wide, segments by STOP color (CSS grid with fr = seconds, or absolutely positioned scaleX-free % widths computed once), hour ticks, "now" marker (transform translateX), hover/focus tooltip; legend chips below. Role=img + aria-label summary; segments keyboard-focusable list fallback = table view.
e) col-5 Donut state time (STOP colors, center = plannedSec h:mm) + col-7 NG list (BarList ng[] name/qty, empty "ไม่มี NG ในกะนี้") + jobs table of the shift (Panel table).
Phone order: HERO, JOB, HOURLY, TIMELINE (scroll-x inside strip not allowed: strip full width, labels hidden, tooltip on tap), STATE, NG.

## 4. GROUP MONITOR /oee/group
Header icon Capacity. Group tabs (segmented, counts: "PRESS 1 (8)", from live.groups; ?g=). Summary line: shift range, group A/P/Q/OEE chips (time-weighted from API).
Grid: grid-cols-1 sm:2 lg:3 2xl:4 gap-3 of MachineCard (memo; equality on machine.key + state + lastCode + shift.* + job.actual + hourly last; ticker text in its own tiny component so timer ticks do not re-render the card). Card: 6px left edge STOP color; top name + state chip; job line "W/O · PART"; TARGET / ACTUAL / DIFF row; "หยุด h:mm:ss" (only when STOP) ; mini OEE value + 3 thin A/P/Q bars (scaleX); Click -> /oee/machine?m=key. Card is a link (focus ring 2px accent, Enter opens). Sorted fixed by name (cards never reorder on update). IDLE card dimmed 60%, "ไม่มีงาน".
Below grid: Panel "SHIFT TIMELINE" = one strip per machine (name column 96px sticky left, 20px strips, shared hour axis on top, now marker line across), phone = horizontal scroll disabled: strips full width, names above each strip. Then Panel "A / P / Q / OEE BY MACHINE": PairBars is 2-series only -> use Columns grouped (4 series: A P Q OEE) on lg, BarList of OEE on phone.
Entrance animation only on first mount (Reveal i staggered 40ms capped at 8); updates: value text swaps, bars transition transform 0.45s.

## 5. States (all pages; Thai copy)
- Loading first time: skeleton (house shimmer from Stock Intel, reduced-motion = static): KPI 6 blocks, panels grey, cards 8 blocks. Text "กำลังโหลดข้อมูล OEE…".
- Refetch: nothing visible (lag badge only).
- Empty (filters): "ไม่พบข้อมูลในช่วงที่เลือก" + button "ล้างตัวกรอง". No machines in group: "ยังไม่มีเครื่องในกลุ่มนี้". Chart empty = NoData "ไม่มีข้อมูล". Machine not picked: "เลือกเครื่องเพื่อดูผลการผลิต".
- Error: red inline Card role=alert "โหลดข้อมูล OEE ไม่สำเร็จ" + RETRY button; keep last data if any, banner above it.
- Stale (lagSec>30 or sync down): amber banner role=status "ข้อมูลไม่เป็นปัจจุบัน — ล่าสุดเมื่อ {HH:mm:ss} ระบบกำลังพยายามเชื่อมต่อใหม่"; cards get grey top badge "ค้าง"; timers freeze (use syncAt, do not count up).
- No permission: house 403 card "ไม่มีสิทธิ์ใช้งานระบบ OEE".
- Disabled: RETRY / buttons disabled+opacity 50 while loading; drill chart items without data not clickable (cursor default).
- Offline (navigator.onLine false): same as stale banner.

## 6. Responsive + a11y
- Desktop >=1024 12-col; tablet 768-1023 2 col grid, KPI 3 cols, drawer 480px; phone <768 single col, KPI 2 cols, tables -> cards (FitTables), drawer = bottom sheet 90vh, tap targets >=44px, no page horizontal scroll.
- Contrast >=4.5:1 text, >=3:1 for bars vs card (#fff). Focus-visible 2px accent ring on chips, tabs, cards, bars. Chart items are buttons (BarList/Donut already). Keyboard: tabs arrows, Esc closes drawer, Tab order = filters > KPI > panels. Live regions: only the stale banner (aria-live=polite); don't announce every tick.
- prefers-reduced-motion: no Reveal, no wipes, no pulse.

## 7. Open points / not checked
- Did not open PartDrawer.tsx, FitTables, DateRange, PageHeader props; frontend dev must copy their usage.
- Hourly machine x hour heatmap needs hourly loss data; not in API (ask backend or skip).
- Icons are existing files only; no OEE-specific icon exists.
- Stop codes 8-14 names unknown; render name from API, color gray.
