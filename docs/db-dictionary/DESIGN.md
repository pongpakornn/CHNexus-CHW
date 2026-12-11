# DESIGN: CHR-Nexus Database (data dictionary, single HTML page)

Scope: one self-contained .html, vanilla JS, data as embedded JSON. House look (white, purple brand, blue "go", DarkGray headers) + product-preview feel. No sidebar: sticky top bar instead.

## 1. Tokens (light default, dark via prefers-color-scheme AND :root[data-theme=dark|light]; data-theme wins)
```
:root{ --bg:#f4f6f9; --surface:#fff; --surface-2:#f4f4f9; --ink:#1a1c1e; --ink-soft:#5f5b66; --line:#e3e1e8;
 --accent:#6750a4; --accent-tint:#f8f6fd; --accent-soft:#d0bcff; --blue:#2563eb; --blue-soft:#eaf1ff;
 --head:#3f3c47; --head-2:#55515e; --code-bg:#1c1c1e; --code-ink:#e8e6ee;
 --ok:#2e7d32; --danger:#c62828; --warn:#ef6c00; --info:#1976d2;
 --grad:linear-gradient(120deg,#8b6fd6,#4f46e5,#2563eb); --shadow:0 1px 2px rgb(0 0 0/.06),0 8px 24px rgb(40 30 80/.08);
 --ease:cubic-bezier(.22,1,.36,1); --r:16px; --r-sm:10px; }
dark: --bg:#141417; --surface:#1e1e23; --surface-2:#26262c; --ink:#ececf1; --ink-soft:#a8a4b3; --line:#34343c;
 --accent:#b69df8; --accent-tint:#26212f; --accent-soft:#4a3c78; --blue:#6d9bff; --blue-soft:#1d2a47;
 --head:#26262c; --head-2:#2e2e36; --code-bg:#0e0e11; --code-ink:#e8e6ee;
 --ok:#66bb6a; --danger:#ef7a7a; --warn:#ffa24d; --info:#64b5f6; --shadow:0 8px 28px rgb(0 0 0/.5)
```
Contrast: ink on bg/surface >= 12:1 both themes; ink-soft >= 4.5:1; accent text only on surface/tint (light #6750a4 = 6.6:1 on white). Status colours always with text/icon.
Fonts: `"IBM Plex Sans Thai","Noto Sans Thai",system-ui,sans-serif`; code `ui-monospace,Consolas,monospace`. Body 600, 16px/1.6. Labels/buttons/chips UPPERCASE, 800, letter-spacing .05em, 12px. Scale: hero h1 clamp(32px,6vw,56px)/900; h2 clamp(22px,3.5vw,32px)/800; card title 17px/800; body 15-16; code 13.
Spacing: 4-based (4 8 12 16 24 32 48 80). Container max 1200px, side pad 16 (phone) / 24 (tablet) / 32 (desktop). Section gap 80px (48 phone).

## 2. Layout
- Top bar 60px sticky, surface @95% + blur: logo "CHR-NEXUS DATABASE", anchor links (OVERVIEW, SYSTEMS, GUIDE), search icon button (phone), theme toggle (3 states: AUTO / LIGHT / DARK, saved in localStorage try/catch), motion toggle (REDUCE MOTION on/off -> sets :root[data-motion=off]).
- Hero: soft grad glow behind (radial purple->blue 12% alpha), h1 "CHR-NEXUS DATABASE", sub (Thai): "พจนานุกรมฐานข้อมูล CHR-Nexus สำหรับเรียนรู้และส่งต่อระบบ". 4 stat tiles (TABLES 138, COLUMNS, SYSTEMS 17, RELATIONS) with count-up 0.9s. Big search field below (56px tall, radius 16, placeholder "ค้นหาตารางหรือคอลัมน์ เช่น WO_NO"). `/` focuses it.
- Search results: dropdown panel under field (fold open 0.4s), grouped TABLES / COLUMNS, max 8 each + "ดูทั้งหมด N รายการ"; hit = highlighted mark (accent-soft bg). Up/Down/Enter/Esc. Empty: "ไม่พบ \"{q}\" ลองคำสั้นลงหรือชื่อคอลัมน์". Debounce 150ms. Click opens table drawer (scrolls column row into view + flash).
- System grid: 4 col >=1100, 3 col >=768, 2 col >=520, 1 col <520, gap 16. Card min-height 168.
- System section (replaces grid area or expands below, anchor #sys-KEY): header with colour bar, icon, name, Thai purpose, back link "ทุกระบบ"; filter input (tables in this system); table cards grid 3/2/1 col, gap 12.
- Guide: numbered rule cards (2 col desktop, 1 col phone), section "แนวทางแก้ไขฐานข้อมูลอย่างปลอดภัย".

## 3. System keys: colour (light / dark accent) + icon (24x24 viewBox, stroke 1.75, round caps, currentColor, no fill)
Colour is only a 4px top bar + icon tile tint (tile bg = colour 12% alpha); text stays --ink. Do not add other UI hues.
| Key | Colour | Icon |
|---|---|---|
| STORE | #0f766e / #2dd4bf | box with lid (cube) |
| SCANNER | #2563eb / #6d9bff | barcode: 5 vertical lines + corner brackets |
| MINREPORT | #b45309 / #fbbf24 | bar chart with down-arrow (min level line) |
| PR | #7c3aed / #b69df8 | document with check + lines |
| PLANNING | #4f46e5 / #818cf8 | calendar grid with bar |
| MASTER | #475569 / #94a3b8 | stacked database cylinders |
| ADMIN | #be123c / #fb7185 | shield with keyhole |
| CHAT | #0284c7 / #38bdf8 | speech bubble, 3 dots |
| KANBAN | #c2410c / #fb923c | 3 columns, cards of unequal height |
| EDP | #6750a4 / #b69df8 | gear + small table grid |
| PCWOF | #15803d / #4ade80 | monitor with play triangle |
| PP | #a21caf / #e879f9 | gantt: 3 staggered bars |
| PALLET | #92400e / #d6a35c | pallet: slab + 3 feet under a box |
| CHEM | #0d9488 / #5eead4 | flask |
| MIFC | #1d4ed8 / #93b4ff | coil / spiral (steel coil) |
| BOM | #9333ea / #c9a0ff | tree: root with 3 child nodes |
| LG | #0369a1 / #7dd3fc | truck |
All light colours >= 4.5:1 on white for icon/stroke use; dark colours >= 4.5:1 on #1e1e23.

## 4. Components
- System card: surface, 1px --line, radius 16, pad 20, shadow rest `0 1px 2px`; top bar 4px colour. Content: icon tile 44x44 radius 12; name 17/800 UPPERCASE; Thai purpose 14/600 ink-soft, 2 lines clamp; footer chips "N TABLES" and "N ROWS" (rows abbreviated 1.2K / 3.4M). It is a `<button>` (full card clickable). Hover: lift -4px, shadow deep, icon tile scales 1.06, top bar grows to 6px. Press scale .98. Focus-visible: 3px accent ring + 2px offset.
- Table card: same shell, smaller (pad 16). Name in mono 15/700 (break-all); Thai desc 13 clamp 2; row count right-aligned; chips PK (accent tint), FK n (blue-soft), VIEW if view. Min 88px tall.
- Chip: 24px tall (visual), radius 999, 12/800 uppercase, bg tint, text accent/blue. Non-interactive chips need no 44px; interactive chips (filter, copy) are min 44x44 hit area via padding/::after.
- Drawer: desktop = right panel width min(720px,92vw), full height, surface, radius 16 on left edge, backdrop black 40% + blur 5px. Phone (<768) = bottom sheet, height 92dvh, radius 20 20 0 0, drag handle bar 40x4, swipe-down optional (close button always). Header sticky: dark gradient (--head -> --head-2) + 3px accent line under, table name white mono, Thai desc, Copy-name button, close X (44px). `role="dialog" aria-modal aria-labelledby`, focus trap, Esc closes, focus returns to the card, body scroll locked, `inert` on page behind.
- Drawer body order: tabs [COLUMNS | RELATIONS | INDEXES | CHECKS | GOTCHAS | SQL]. Tabs: `role=tablist`, arrows Left/Right, Home/End; active = 3px accent underline that glides (transform, .35s); scrollable row on phone with edge fade; each tab min-height 44.
- Columns table: header dark gradient + 3px accent line, white uppercase; cols NAME (mono, sticky left), TYPE, NULL, DEFAULT, KEY (PK/FK chip), NOTE (Thai). Row hover accent-tint. Phone (<768): each column becomes a card (name + chips line, then type/null/default as label:value pairs, note). Column search inside drawer.
- SQL tab: sub-tabs SELECT / INSERT / UPDATE / DELETE + BACKUP / ADD COLUMN + ROLLBACK. Code block: --code-bg, radius 12, 13px mono, horizontal scroll, tabindex=0, simple token colours (keyword #c4a7ff, string #8fd694, comment #8b8794). Above it a safety note box (warn left bar 4px + icon + Thai text). Button COPY (blue, 44px) top-right: label becomes "คัดลอกแล้ว" 1.5s, `aria-live=polite`. Rule: UPDATE/DELETE scripts must contain BEGIN TRAN ... ROLLBACK first and a WHERE; DELETE shows backup table step first.
- Gotchas: list with warn icon + Thai text. Relations: rows "THIS.col -> OTHER.col" as buttons (open that table, drawer content crossfades).
- Buttons per house: .btn blue (COPY), .btn-ghost (secondary), radius 12, 800 uppercase, min 44px.

## 5. States
- Loading: data is embedded so none; search shows skeleton shimmer only if index build > 150ms.
- Empty: no tables in filter "ไม่พบตารางที่ตรงกับ \"{q}\""; no indexes/checks/relations "ไม่มีข้อมูลส่วนนี้"; no gotchas "ยังไม่มีข้อควรระวังสำหรับตารางนี้".
- Error: JSON parse fail banner (danger) "โหลดข้อมูลไม่สำเร็จ รีเฟรชหน้าอีกครั้ง"; copy fail (clipboard blocked) toast "คัดลอกไม่ได้ เลือกข้อความแล้วกด Ctrl+C" and select the code.
- Disabled: opacity .5, cursor not-allowed, `aria-disabled`; e.g. COPY while empty.

## 6. Motion (ease var(--ease); transform/opacity only)
- Scroll reveal (house `.si-rise`): IntersectionObserver threshold .15, rootMargin 0 0 -8% 0, once; from `translate3d(0,18px,0) scale(.985)` opacity 0, to none; opacity .65s, transform .8s; `--d` = min(index*60ms, 360ms) per row of cards (reset index per batch; no delay after data-done). Stat tiles count-up .9s.
- Hero: h1, sub, stats, search rise in sequence 0/80/160/240ms, 0.7s.
- System card hover .45s; open system: grid fades 180ms then section `.page-in` children stagger 50ms cap 300ms; scrolls to top of section smooth.
- Drawer: backdrop fade .25s; panel slide in from right (phone: from bottom) translate 100% -> 0, .5s; close .2s, keep mounted until end. Tab content `.view-in`: fade + rise 8px + blur 2px -> sharp, .3s. Column rows stagger 20ms cap 200ms (first 10 only).
- Search panel fold .4s; copy button label swap .2s; theme switch: bg/ink/surface `transition .3s`.
- Active top-bar link underline glides on scroll (IntersectionObserver spy).
- Reduced motion: `@media (prefers-reduced-motion:reduce)` AND `:root[data-motion=off]` both -> `*{animation:none!important;transition:none!important}`, reveal elements shown immediately, count-up shows final value. Toggle in top bar defaults to the OS setting.

## 7. Responsive
- Phone <640: 1 col cards, drawer = bottom sheet, columns as cards, stat tiles 2x2, top bar shows logo + search icon + theme + menu; test at 360px, no horizontal page scroll (code blocks scroll inside).
- Tablet 640-1023: 2 col system cards, 2 col table cards, drawer width 92vw max 720.
- Desktop >=1024: 3-4 col, drawer right panel. Max container 1200.
- Touch: all interactive >= 44x44 CSS px; spacing between targets >= 8px. Use dvh not vh. Safe-area padding `env(safe-area-inset-bottom)` on sheet.

## 8. A11y
- Landmarks: header, nav, main, sections with h2, skip link "ข้ามไปเนื้อหา". One h1. Cards are buttons with accessible name "{system}, {n} ตาราง".
- Focus ring: 3px `--accent` (blue on dropdown/search list) with 2px offset, always visible via :focus-visible, never removed; contrast >= 3:1 against both themes.
- Keyboard: Tab order natural; `/` focus search; Esc closes drawer/search; tabs per ARIA pattern; search list is `role=listbox` with `aria-activedescendant`; result count in `aria-live=polite`.
- Colour never sole signal (PK/FK/NULL as text chips). Theme toggle has `aria-pressed`/label. `lang="th"`, code blocks `lang="en"`.
- No emoji; icons inline SVG `aria-hidden` unless standalone (then `<title>`). No window.print, no downloads.

## 9. Fixed Thai copy
Hero sub above. Nav: OVERVIEW / SYSTEMS / GUIDE. Stats labels: TABLES, COLUMNS, SYSTEMS, RELATIONS. Section titles: "ระบบทั้งหมด", "ตารางในระบบ {name}", "คู่มือแก้ไขฐานข้อมูลอย่างปลอดภัย". Card CTA: "เปิดดูตาราง". Safety notes: SELECT "อ่านอย่างเดียว ปลอดภัย"; INSERT "ตรวจ PK/ค่า NOT NULL ก่อนรัน แล้วลองใน BEGIN TRAN ... ROLLBACK"; UPDATE "ต้องมี WHERE เสมอ ลอง BEGIN TRAN แล้วดูจำนวนแถวก่อน COMMIT"; DELETE "สำรองข้อมูลลงตารางสำรองก่อนลบ และขออนุมัติก่อน"; ADD COLUMN "เพิ่มคอลัมน์ได้เลยถ้า NULL หรือมี DEFAULT; มี script ย้อนกลับคู่กัน". Footer: "เขียนเฉพาะฐาน CHR-Nexus เท่านั้น; ERP, StorePC, EDP_SYSTEM อ่านอย่างเดียว".
