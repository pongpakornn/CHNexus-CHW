# DESIGN: LAYOUT flex2 (selection panel + toolbox)
Reuse only: `mlm-card is-open`, `mlm-tool is-layout` (+ `.mlm-tools`), `mlm-icon`, `mlm-add`, `mlm-color`, `mlm-note`, `mlm-thumb`, `mlm-seg`, `mlm-step`, `field`, `btn`, `btn-ghost`, house `Select` / `ComboBox`. No new colours: accent = `text-accent`, muted = `text-ink-soft`, chip bg = `bg-surface-2`. Labels UPPERCASE English 10.5-12.5px (as LayoutPanel), messages Thai. Not verified: exact token values in model.css (only class names read).

## 1. Panel order (selection card, top to bottom)
1. Header row: title (`groupTitle`) + lock badge (see 3) + DONE (`is-main`) in the toolbar.
2. Action row `.mlm-tools`: GROUP / UNGROUP / LOCK / ADD NEXT / DUPLICATE (icon + text button, `!px-2.5`, title = label + shortcut).
3. Position/size fields (existing). 4. COLOR swatches. 5. LABEL (box only). 6. NBT NO. (NBT pallet only). 7. SAVE AS TOOL.
Rows 4-6 show only for items that support them. Locked item: rows 3-6 `disabled`, row 2 keeps only LOCK (as UNLOCK), DUPLICATE, SAVE AS TOOL.

## 2. Multi-select state
- Card header: `N ITEMS SELECTED` (mono 13px extrabold, like groupTitle). Below, `mlm-note`: "กด Shift ค้างแล้วคลิกเพื่อเพิ่ม/เอาออก · ลากกรอบบนพื้นว่างเพื่อเลือกหลายชิ้น".
- Only GROUP, LOCK, DUPLICATE, COLOR, DELETE enabled; position fields hidden (show "ตำแหน่งแก้ได้ทีละชิ้น").
- Mixed colour: no swatch `is-on`; mixed lock: LOCK shows aria-pressed="mixed".
- GROUP enabled when N>=2 and not already one group. UNGROUP enabled when selection contains a group.
- Selected group shows existing note "กลุ่มเดียวกัน ย้ายและหมุนไปด้วยกัน".
- Enter card: `mlm-step` glide (same as other cards), no replay when N changes (stable key).

## 3. LOCK
- Toggle button, `aria-pressed`, label LOCK / UNLOCK, icon padlock closed/open. On = `is-on` style of `mlm-color.is-on` (accent ring).
- Badge on header: chip "LOCKED" (`rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-extrabold text-ink-soft`, like the "บนผัง" chip) + padlock icon `aria-hidden`; also a small padlock on the 3D item label.
- Locked item: gizmo hidden, drag ignored; click still selects. Tooltip on drag attempt = toast below.

## 4. ADD NEXT
- `mlm-add` button "ADD NEXT" (fence/rack): clones the item flush at its end along its axis, selects the clone; repeatable by Enter. Disabled when locked or at limit.
- Also offered after dropping a fence next to another: `mlm-note` with ADD NEXT inside (`.mlm-note button`), auto-dismiss 6s.

## 5. COLOR swatches
- Row of 8 `mlm-color` buttons, order: BLACK GREY BLUE GREEN RED YELLOW ORANGE WHITE. `role="radiogroup" aria-label="COLOR"`, each `role="radio" aria-checked`, `aria-label` = colour name, `title` same.
- Swatch 20px (28px tap target on tablet/phone via padding); white gets `border-black/20` (as existing `<i>` chip); on = `.is-on`.
- Fits one row at 300px; else wraps (flex-wrap gap-1.5). Arrow keys move between swatches (roving tabindex).

## 6. LABEL (box) and NBT
- LABEL: `Select` with options CHR, CUSTOMER. Choosing CUSTOMER reveals `ComboBox` "CUSTOMER CODE" (type-ahead, customers from system; Thai placeholder "ค้นหารหัสลูกค้า"). Box text shows CHR or CHR-<CODE>.
- NBT NO.: `field` type=number, min 1, max = count in Model Line, step 1, inputMode numeric. Helper `mlm-note`: "มีจริง {max} ตัว". Out of range: field red border + `role="alert"`.

## 7. Tool thumbnails (toolbox `.mlm-thumb`)
- Size 40x40 in list (same as existing `.mlm-thumb`), 56 in drag ghost; `object-fit: contain`, bg `bg-surface-2`.
- Generating: placeholder = fallback `Icon` (as line 418) + soft pulse is NOT allowed (no infinite animation) -> static icon + `aria-busy="true"`; swap to `<img>` with 0.3s opacity fade when ready.
- Failed: keep icon, add small "!" dot, title "อัปโหลดรูปไม่สำเร็จ · ลองใหม่"; click retries.
- Upload in SAVE AS TOOL form: file preview 64px before submit.

## 8. Keyboard hint chips
Row at card bottom, `text-[10.5px] text-ink-soft`, each chip = `<kbd>` in `rounded bg-surface-2 px-1.5 py-0.5 font-mono font-bold`:
SHIFT+CLICK เลือกหลายชิ้น · CTRL+G GROUP · CTRL+SHIFT+G UNGROUP · CTRL+L LOCK · CTRL+D DUPLICATE.
Hidden on phone/touch (`@media (hover:none)`); collapsed to a "?" icon button (`mlm-icon`, `aria-expanded`) on tablet. Shortcuts ignored while a `field` has focus.

## 9. Thai copy (toasts / errors, house toast, role=status; errors role=alert)
- Locked: "ชิ้นนี้ถูกล็อกอยู่ ปลดล็อกก่อนจึงจะย้ายหรือแก้ไขได้"
- Max levels: "วางซ้อนได้สูงสุด {n} ชั้น" (pallet 4; black box on black pallet 5 per stack, 20 boxes per pallet)
- Deck full: "พื้นที่ชั้นนี้เต็มแล้ว วางเพิ่มไม่ได้"
- Thumbnail failed: "อัปโหลดรูปตัวอย่างไม่สำเร็จ ลองใหม่อีกครั้ง"
- Group: "จัดกลุ่ม {n} ชิ้นแล้ว" · Ungroup: "แยกกลุ่มแล้ว" · Lock: "ล็อกแล้ว" / "ปลดล็อกแล้ว" · Add next: "ต่อเพิ่มแล้ว"
- GROUP with <2: "เลือกอย่างน้อย 2 ชิ้นก่อนจัดกลุ่ม". Locked items inside a selection: "ข้าม {n} ชิ้นที่ล็อกอยู่".

## 10. Responsive
- Desktop: panel as now; action row single line, wraps to 2.
- Tablet (`compact`/`is-sheet`): action buttons icon-only (label via aria-label/title), swatches 28px targets, hint chips collapsed.
- Phone: sheet; action row horizontal scroll-snap `overflow-x-auto`, min tap 40px; multi-select via a SELECT toggle button (no Shift): tap items to add; two-finger N/A.

## 11. A11y
- Toolbar keeps `role="toolbar"` + arrow-key roving; toggles use `aria-pressed`; disabled via `disabled` + title explains why.
- Focus ring: existing `:focus-visible` list in model.css (add new classes to it, do not invent). After GROUP/UNGROUP/ADD NEXT focus stays on the pressed button.
- Toasts do not steal focus. Colour is never the only signal (names in aria-label, lock has icon + text).
- Contrast: chip text `text-ink-soft` on `bg-surface-2` must be >=4.5:1 (not measured; check in browser).

## 12. Motion
- Cards/rows: `mlm-step` glide (ms-menu feel: 0.45s `--ease-drop`, items rise 26px staggered 60ms) only on first open of the card.
- Action row buttons appear/disappear by opacity only (no layout jump); COLOR/LABEL/NBT rows use clip-path wipe `--ease-drop` when they show/hide with selection type.
- Toasts: opacity + translateY, 0.3s. `prefers-reduced-motion`: opacity only. Animate transform/opacity/clip-path only; no infinite loops.

## Round 3
Same reuse list as above; no new classes except what model.css already lists. Toasts via `useToast` (role=status; errors role=alert).
### R3.1 DRAW FENCE (Sims-style)
- Entry: toolbox tool "DRAW FENCE" (`mlm-tool is-layout`, fence icon) AND `mlm-add` "DRAW FENCE" in the fence selection card. `aria-pressed`, `is-on` while active. Active hint `mlm-note`: "คลิกจุดเริ่ม แล้วลากหรือคลิกจุดถัดไปเพื่อต่อรั้ว · ดับเบิลคลิกหรือกด ENTER เพื่อจบ · ESC ยกเลิก". Cursor crosshair; orbit/pan paused, wheel zoom stays.
- Flow: press = anchor; drag or move+click = next corner; each click fixes a run and starts the next from its end (polyline). Floor plane only; no pick of items.
- Ghost: spans of the real fence model (2 m each) at 40% opacity, accent tint; length rounds up to whole spans (ceil), ghost shows exactly what will be placed.
- Readout chip near pointer (offset 16px right/down, flips at edges): `rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[11px] font-extrabold` text "6.0 M · 3 SPANS" (1 decimal). Locked colour never the only signal: text always present. `aria-live="off"` (pointer chip); final result is announced by toast.
- Snap: angle 0/45/90 (relative to world X) and length to 0.1 m; points snap to existing fence ends within 0.3 m (ghost end dot turns accent). SHIFT held = free angle and free length. Chip shows "SNAP 45°" or "FREE" as 3rd part.
- Cancel: ESC drops the current run only (placed runs stay); second ESC exits mode. Right-click = undo last run. Min run 1 span; shorter click = ignored.
- Finish (ENTER / double-click / DONE / toggle tool off): all runs become ONE group (selected), one undo step. Toast "OK": "วางรั้วแล้ว {n} ช่วง · {m} เมตร". Over MAX_ADDED: stop at limit, toast warn "เพิ่มอุปกรณ์ได้ไม่เกิน {max} ชิ้น วางรั้วเท่าที่ได้แล้ว". Zero spans: "ยังไม่ได้วางรั้ว".
- Disabled: no edit rights or locked scene -> button disabled, title "ไม่มีสิทธิ์แก้ไขผัง".
- Touch: tap-drag works (pointer events, `touch-action:none` on canvas while active); long press not used. Floating DONE `btn` (is-main) + CANCEL `btn-ghost` bottom-centre of canvas, min 44px; chip sits 48px above the finger (not under it). Pinch zoom stays.
- A11y: toolbar button focusable; ENTER/ESC work from keyboard; keyboard-only alternative = ADD NEXT (section 4) with arrow keys to rotate; mode state in `aria-pressed` + live toast "เข้าโหมดวาดรั้ว" / "ออกจากโหมดวาดรั้วแล้ว" (role=status).
### R3.2 FLOOR FILL tool (FLOOR_FILL.glb)
- Entry: toolbox "FLOOR FILL" (`mlm-tool is-layout`). Click = draw mode like R3.1 (hint "ลากเป็นสี่เหลี่ยมเพื่อทำพื้น · ESC ยกเลิก"); drag-drop of the tool = default 2 x 6 m WALKWAY.
- Rectangle: press corner, drag, release; ghost with the chosen colour at 60%; chip "W 3.0 M × D 8.0 M". Snap 0.1 m; Shift = free; Alt not used. WALKWAY STRIP: `mlm-seg` MODE: RECT | STRIP; STRIP = drag a centreline, width from W field (default 1.2 m), ghost chip "L 8.0 M · W 1.2 M".
- Selection card fields (`field` number, 0.1 step): W (0.2-60), D (0.2-60), EDGE W (0.03-1, empty = no edge; clear button "ไม่มีขอบ"), COLOR swatches (`mlm-color`, `radiogroup`): WALKWAY (first; blue fill + cream edge, aria-label "ทางเดิน WALKWAY"), BLUE GREEN YELLOW RED ORANGE GREY WHITE BLACK. WALKWAY picked = EDGE W auto 0.12 if empty. Handles on 4 sides also resize (gizmo as existing).
- Errors: out of range -> field red border + role=alert "ค่าต้องอยู่ระหว่าง {min}-{max} เมตร". Layers: floor fill always under items (no stacking limit), not counted toward "วางซ้อน".
- Empty/loading: tool thumb per section 7. Disabled: same as R3.1.
### R3.3 ROT field + snap hint (floor items: fence, floor fill, hazard area)
- `field` ROT (deg, step 1, 0-359, wraps; arrow up/down +1, Shift+arrow +15, Enter commits, Esc reverts). Next to it `mlm-seg` SNAP: 0 | 45 | 90 | FREE (default 45 for fence, 90 for floor fill). Hint `mlm-note`: "กด Shift ค้างขณะหมุนเพื่อหมุนอิสระ". Chip near pointer while rotating: "ROT 45° · SNAP". Hazard stripe area must show ROT 0 when straight (stripes aligned to its own edge).
### R3.4 LABEL live preview
- Under LABEL Select (section 6): preview tile 96x40 `bg-surface-2 rounded` with black box face (#1b1b1b) and white text exactly as baked (CHR or CHR-<CODE>), mono extrabold 14px, text shrinks to fit (min 9px, ellipsis). Updates on every keystroke / pick; text colour is always white on dark = 17:1. `aria-label="ตัวอย่างข้อความบนกล่อง"`, not focusable. Empty CUSTOMER -> shows "CHR-?" muted and helper "เลือกรหัสลูกค้าก่อน". Unknown code: "ไม่พบรหัสลูกค้านี้". 3D box text must match the tile (bug 159 acceptance).

## Round 4
Same reuse list. No new classes: chips = `mlm-seg` buttons in a scroll row; swatches/steppers = `mlm-color`/`mlm-step`. Photo 169: tabs EQUIPMENT/MACHINES/CHANGES, then list; the chip row sits between tabs and list, EQUIPMENT tab only (MACHINES keeps its own filter). Not measured: real widths, contrast.
### R4.1 CATEGORY chips (EQUIPMENT)
- Row `role="radiogroup" aria-label="CATEGORY"`, `overflow-x-auto` scroll-snap, no wrap, hidden scrollbar, fade at right edge (mask, no blur). Chip = `mlm-seg` button 28px high (40px tap on phone), text UPPERCASE 10.5px + count in `font-mono text-ink-soft`.
- Order: ALL first, then PALLET, BOX, BIN, RACK, SLIDE, CART, VEHICLE, FENCE, FLOOR, MARK, OFFICE, STRUCTURE, OTHER, CUSTOM (own tools). Only categories with count>0 show. Selected = `is-on`, scrolled into view. Default ALL; remembered per session.
- Thai labels via title/aria-label: พาเลท, กล่อง, ถัง, ชั้นวาง, สไลด์, รถราง, รถ, รั้ว, พื้น, เครื่องหมาย, ออฟฟิศ, โครงสร้าง, อื่นๆ, ของฉัน.
- Filter motion = ms-menu: list clip-path wipe 0.45s `--ease-drop` + items rise 26px stagger 60ms after 120ms; stable keys, list scrollTop resets to 0, focus stays on the chip. Reduced motion: opacity only.
- Empty category: `mlm-note` "ยังไม่มีรายการในหมวดนี้". Search (if present) filters inside the chosen chip; zero hits: "ไม่พบรายการ · ลองเลือก ALL".
- Keys: Left/Right move between chips (roving tabindex), Enter/Space selects.
### R4.2 FLOOR ONLY toggle
- Where: toolbar of LAYOUT card header (next to the existing tool buttons), `mlm-icon` toggle, icon = floor tile/grid, label "FLOOR ONLY", `aria-pressed`, `is-on` = accent ring. Shortcut F (ignored in fields).
- On: plant models, props, boxes, machines become non-pickable and drawn at 15% opacity (opacity only); floor items (FLOOR_*, floor.json base marks, lines) stay full and editable. Chip on canvas top-left "FLOOR ONLY" with an X.
- Auto-on: when a FLOOR / MARK tool is picked, a floor item is selected, or DRAW floor mode starts. Auto-off: when the user picks a non-floor tool or selects a non-floor item. Manual choice wins: if the user turns it off by the toggle (or chip X) it stays off until the next floor-tool pick.
- Hint `mlm-note` on turn-on: "โหมดพื้น: แสดงและแก้ไขเฉพาะพื้น · กด F หรือปุ่มเดิมเพื่อกลับ". Toast on auto-on: "เปิดโหมดพื้นให้แล้ว (แตะ F เพื่อปิด)". Off: "แสดงทุกอย่างแล้ว".
### R4.3 Floor selection card
- LINE STYLE `Select` (FLOOR_LINE / FRAME / FILL edge): SOLID เส้นทึบ, DASH เส้นประ, RED-WHITE ลายขาวแดง, BLACK-YELLOW ลายเหลืองดำ. Each option shows a 40x8 swatch (SOLID bar, dashes, red/white stripes, black/yellow stripes at 45 deg) + label; swatch `aria-hidden`; colour never the only signal (text label).
- LAYER row: `mlm-step` buttons BRING UP (ขึ้นบน) / SEND DOWN (ลงล่าง) + number `field` LAYER (-50..50). Hint: "พื้นที่ถูกทับ ให้กดขึ้นบน หรือกดปุ่ม RAISE". RAISE button (`btn`, icon arrow-up) = put on top of all overlapping floor items (Layer = max+1), toast "ยกขึ้นบนสุดแล้ว". Disabled at limit: "ชั้นสูงสุดแล้ว (50)".
- Models over a floor: a floor item stays selectable via FLOOR ONLY or a click on its edge strip; no hit-through list added.
### R4.4 SCALE (STOP MARK / scale:true)
- `field` SCALE x (0.25-4, step 0.05) + `mlm-seg` 0.5x | 1x | 2x; 3D grip = corner handle of the gizmo (drag; Shift = 0.05 steps, locks aspect). Error role=alert: "ขนาดต้องอยู่ระหว่าง 0.25-4 เท่า".
### R4.5 MEZZANINE + STAIRS cards
- MEZZANINE: fields W (1-40), D (1-40), H DECK HEIGHT (1.5-6), step 0.1 m; COLOR swatches = deck colour (R3.2 list, GREY default); note "ราวกันตกอยู่ขอบเปิดอัตโนมัติ". Errors: "ใหญ่สุด 40 × 40 เมตร", "ความสูงต้องอยู่ระหว่าง 1.5-6 เมตร".
- STAIRS: W (0.6-3), D RUN (1-12), H RISE (0.5-6). Chip readout "ขึ้นได้ {steps} ขั้น". If H differs from nearest deck height by >0.05 m: `mlm-note` "บันไดสูง {h} ม. แต่ชั้นสองสูง {d} ม. · กด ปรับให้เท่ากัน" with FIT TO DECK (`mlm-add`).
- Hole: when the top landing touches a deck, the deck gets a cutout (W x landing); dashed accent outline on the cutout shown 1.5 s once (opacity), chip "เจาะช่องบันไดแล้ว". Moving the stairs away fills it back. Nothing saved for the hole. Several stairs per deck allowed; deleting the deck leaves the stairs.
- Not touching: ghost turns amber while dragging + note "บันไดยังไม่แตะชั้นสอง ลากให้ชนขอบชั้นสองเพื่อเจาะช่อง"; placement still allowed (free-standing).
- Items on a deck follow the R2 stacking rules.
### R4.6 Responsive + a11y
- Tablet: chip row stays one row, FLOOR ONLY icon-only. Phone: sheet, chips 40px tap, LAYER/SCALE rows stack, steppers min 44px, SCALE via field/seg only (no Shift).
- All new controls: `aria-label`, disabled via `disabled` + Thai title with reason, existing `:focus-visible` list, toasts role=status, errors role=alert, no focus steal on filter or auto FLOOR ONLY; chip/count `text-ink-soft` on `bg-surface-2` >=4.5:1 (check in browser).
