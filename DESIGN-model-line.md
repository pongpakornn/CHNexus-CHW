# DESIGN - MODEL LINE INTERACTIVE (preview) - route /model-line

Tokens reused from globals.css:5-26 (--bg #f4f6f9, --surface #fff, --surface-2 #f4f4f9, --ink #1a1c1e, --ink-soft #5f5b66, --line #e3e1e8, --accent #6750a4, --accent-soft #d0bcff, --ease-drop). Light theme only. Labels UPPERCASE English, messages Thai. Copy chip/panel markup patterns from cims/layout-3d/Layout3DPage.tsx (rounded-xl border-line/60 bg-surface shadow-sm, text-[11px] font-extrabold uppercase tracking-wide).

## 1. Layout (canvas = whole content area, HUD floats over it with small footprint)
Page root: `relative h-full overflow-hidden bg-[#e9ecf1]`, canvas `absolute inset-0` (no page padding, full-bleed; shell sidebar + top bar unchanged).
All HUD pieces are `pointer-events-none` wrappers with `pointer-events-auto` only on the controls, so drag/zoom works through gaps.

Desktop >=1280
- TOP-LEFT (12px inset): SearchBox 280px + result dropdown (max 8 rows, house `.ms-menu` wipe). Under it: BAY chip row (horizontal scroll, one line, 32px chips): ALL, TOOL ROOM, F1..F10, AMMONIA, STORE FG, UTILITY.
- TOP-RIGHT: icon+text buttons RESET VIEW, QUALITY (AUTO/HIGH/LOW segmented, 3 segs, 28px).
- LEFT-BOTTOM: category legend, 2-col grid card 232px wide, 19 rows 24px (swatch 12px + NAME + count). Click = isolate (others fade to 18% opacity + grey); click again = clear; "SHOW ALL" link at top. Multi-select allowed (toggle).
- RIGHT: info panel 340px wide, top 56px (below the top-right buttons) to bottom 12px, only when a machine is selected. Canvas is NOT resized; panel overlays the right edge (camera target offset 170px left so the machine stays visible).
- BOTTOM-RIGHT corner (when no panel): hint "ลากเพื่อหมุน · ล้อเมาส์ซูม · คลิกเพื่อเลือก". Bottom-centre: loading line + count (see 5).
Tablet 768-1279: same, legend collapses to a 40px button "LEGEND" that opens the same card upward (clip-path wipe); info panel 300px; bay chips scroll horizontally; hint hidden.
Phone <768
- Top: SearchBox full width (inset 8px); below it bay chips row (scroll-x, snap, no wrap); RESET VIEW + QUALITY become 36px icon-only buttons stacked at right edge under the chips (aria-label kept).
- Legend = single-row chip row above the bottom edge (scroll-x, 32px chips, swatch + name); tap = isolate.
- Info panel = bottom sheet: height auto, max 46vh, radius 16px top, grab bar 36x4px, drag down >60px or tap X or Esc closes. Canvas stays interactive above it; camera target offset up 20vh.
- Touch: 1 finger orbit, 2 finger pan/zoom; tap-targets >=40px (chips 36px + 4px gap acceptable).

## 2. Category colours (flat, desaturated industrial; floor is #dfe3e8 so every swatch must be darker/more chromatic than floor; label text always ink)
PRESS #c0392b | ROBOT #e08a00 | MACHINING #2f6fa8 | EDM #6c4fa3 | GRINDER #3a8f85 | SAW #8a6d3b | TUBE BENDER #1f8a5b | PIPE #4f8f2f | LEAK TEST #1495a8 | WELDING #d35400 | DRILL / TAP #5b6fb5 | HAND TOOL #7a7f87 | INSPECTION #b03a7a | COIL LINE #3f4a5a | FURNACE #a63d2f(hatch lighter #c8573f to separate from PRESS by tone) | PAINT #8e44ad -> use #9b59b6 | AMMONIA #2aa198 | COMPRESSOR #34495e-> use #5d7184 | STATION #a3a9b2.
Note: spec lists 19 names for "14 categories": implement 19 legend rows from catalog; if catalog has 14, show only those with count>0. Do not rely on colour alone: legend row shows count and selected machine panel shows category NAME text.
Proxy and GLB use their flat Blender colours; category colour is applied to the proxy block and to a 3px ground ring under the machine when isolated.

## 3. Scene look (realistic, calm, no neon)
- Background/fog: #e9ecf1, linear fog start 180 m end 520 m (hides far clipping, same tone as sky).
- Floor: plane #dfe3e8, tiny 1 m grid via a single tiled alpha texture 512px (opacity .35, lines #cfd4db). No reflections.
- Bays: floor slab per bay #e6e9ee with outline 0.4 m #9aa3af (LineSegments, one draw call); walls only as low 0.3 m kerb at plan edges, NO roofs (top-down readable). Ammonia and utility yard slab #d6dbd2 (outdoor feel).
- Bay labels: sprites on the floor edge, fixed 14 m tall text, canvas-textured once (font 700 Inter/Noto Sans Thai, ink #1a1c1e on white 85% pill). Face camera yaw only; fade (opacity) out when camera < 40 m from that bay; machine name labels only for hovered/selected (DOM tooltip).
- Light: HemisphereLight sky #ffffff ground #b8bec7 intensity .9 + one DirectionalLight warm #fff4e0 intensity 1.1 from (-120,200,80); shadow map only on HIGH desktop, 2048, single cascade covering the current bay, off on phone/LOW. Tone: ACES off, sRGB output, exposure 1.
- Hover: emissive tint accent #6750a4 at .35 + cursor pointer; selected: accent outline ring on floor (animated scale 1->1.08 once, 0.3 s) and bright edge. Dimmed (legend filter): opacity .18 via instance colour lerp, not new materials.
- Camera: perspective 35deg, default isometric-ish elevation 52deg showing full plant 308x66 (fit to width); orbit limits polar 15-80deg, min distance 6 m, max 460 m; damping .08.

## 4. Info panel (machine selected)
Header: category swatch + NAME (text-base font-extrabold, 2 lines clamp) + X button (36px). Code under it (tabular, ink-soft).
Rows (dl grid like Layout3DPage:89): CODE, CATEGORY, BAY, SIZE W x D x H (m, 2 dp), TRIANGLES (thousands separator), STATUS.
STATUS pill: RUN = #1e8e4e on #e6f4ec, IDLE = #b26a00 on #fdf1dc, both with a dot + text (never colour only). Simulated: caption "จำลองสถานะ (ยังไม่เชื่อมข้อมูลจริง)" 11px ink-soft.
Button PLAY / PAUSE (44px, full width, accent bg white text, toggles aria-pressed): PLAY runs moving part animation + beacon; label flips to PAUSE. Disabled state (machine has no moving parts): grey, text "ไม่มีชิ้นส่วนเคลื่อนไหว".
Footer: "MACHINES IN BAY" mini list (max 6 chips, click = select that machine).
Motion: open = panel clip-path inset(0 0 0 100%) -> inset(0) 0.45s var(--ease-drop) + opacity; rows then glide up 26px (translateY) one by one, stagger 60ms after 120ms (same as .ms-item). Close = reverse 0.25s. Phone sheet: translateY(100%) -> 0 same easing. Switching machine while open: no wipe replay, rows cross-fade 0.15s opacity. prefers-reduced-motion: opacity only, 0.15s.
Camera fly: bay chip / bay click = 0.9 s eased (ease-out expo, matches --ease-drop) tween of camera position + target, frame loop runs only during the tween. Machine click = 0.6 s focus to 14 m from machine. Interrupted instantly by user drag. RESET VIEW = same 0.9 s tween to default.

## 5. States
- Loading: NO spinner/overlay. Scene (floor, bays, labels, instanced proxy blocks) shows at once; GLBs stream in. Bottom-centre pill: 2px accent progress line (scaleX transform, not width) + "กำลังโหลดโมเดล 120/297" tabular; fades out 0.4 s when done. Controls usable during load. Pill is aria-live="off" (not chatty); one polite announce at end "โหลดโมเดลครบ 297 เครื่อง".
- WebGL unavailable / context lost: centered Card over bg: title "แสดงผล 3D ไม่ได้", body "เบราว์เซอร์หรือการ์ดจอนี้ไม่รองรับ WebGL ลองเปิดด้วย Chrome / Edge รุ่นล่าสุด หรือเปิดการเร่งฮาร์ดแวร์", button "ลองใหม่". Context lost: toast "การแสดงผล 3D หยุดชั่วคราว กำลังกู้คืน…" then auto-restore.
- Empty search: dropdown row "ไม่พบเครื่องจักรชื่อนี้". Filter results zero: legend row count 0 -> disabled (opacity .45, not clickable). Model file failed: that machine stays as proxy block, toast once "โหลดโมเดลบางเครื่องไม่สำเร็จ (n)". Panel disabled controls: see 4.
- Quality: AUTO = start HIGH on desktop / LOW on phone, drop a step if 20 frames > 24 ms; badge shows current resolved level "AUTO · LOW". LOW: DPR 1, no shadow, GLB only < 25 m; HIGH: DPR <= 2 (cap 1.75), shadow, GLB < 60 m.

## 6. Components (states)
Chip (bay): 32px, rounded-full, border line, text 12px extrabold uppercase; hover bg surface-2; active/selected bg accent text white; focus-visible 2px outline accent offset 2px. Legend row: same states, selected = swatch ring + bold; dimmed rows when others isolated. Buttons: house button class, disabled opacity .5 + cursor not-allowed. HUD cards bg white 92% opaque (no backdrop-blur), shadow-sm.

## 7. Accessibility
- Contrast: ink on white >= 12:1; ink-soft #5f5b66 on white 6.5:1; white on accent #6750a4 6.6:1; pill text colours above >= 4.5:1. Colour is never sole signal.
- Canvas: role="application" aria-label="แผนผังโรงงาน 3 มิติ" tabIndex 0. Keyboard on canvas: arrows orbit, +/- zoom, Shift+arrows pan, Home = RESET VIEW, Enter on a hovered/focused search result selects it.
- Tab order: SearchBox -> bay chips (arrow keys move between chips, roving) -> RESET VIEW -> QUALITY -> legend rows -> canvas -> panel (focus moves to panel header on open; PLAY button reachable) . Esc: closes search list first, then panel, then clears legend isolation; focus returns to the element that opened it (or canvas).
- aria-live="polite" region (sr-only): on selection "เลือก <NAME> · <CATEGORY> · <BAY> · สถานะ RUN"; on bay fly "เลื่อนกล้องไป <BAY>"; on filter "แสดงเฉพาะ <CATEGORY> n เครื่อง".
- prefers-reduced-motion: camera tweens become 0.2 s, panel fade only, no ring pulse.

## 8. Copy (Thai) summary
Search placeholder "ค้นหาชื่อเครื่องจักร…" | RESET VIEW tooltip "กลับมุมมองเริ่มต้น" | QUALITY tooltip "คุณภาพภาพ (AUTO ปรับเอง)" | Legend title "หมวดเครื่องจักร" | Panel empty hint "คลิกเครื่องจักรเพื่อดูรายละเอียด" | Selected-clear "ล้างการเลือก" | Preview badge "PREVIEW · ข้อมูลตำแหน่งยังเป็นค่าจำลอง".

## 9. Perf guardrails (design side)
HUD updates via React state outside canvas; hover tooltip positioned with transform in rAF only when pointer moved; no CSS `infinite` animation anywhere; legend/panel use only transform/opacity/clip-path; no backdrop-filter; labels sprites cached; render on demand (matches PLAN-model-line.md:21-23).

## Unsure / not checked
Exact top-bar height and shell height var (not read; use h-full of content area); whether SearchBox/Card in components/layout/Page accept these props (not opened); catalog category count (19 names vs "14"); Thai font in canvas sprites depends on loaded web font; colour hexes not checked in-browser.
