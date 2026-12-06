# DESIGN-1209: BOM ROUTING + Kanban + PRODUCTION ORDER (UX analysis, no code changed)
Refs: RoutingPage.tsx (master/bom), pp/orders/page.tsx. Not opened this pass: SetKanban.tsx, KanbanOrders.tsx, FlowPreview.tsx, ZonePage.tsx, BomPage.tsx, SKILL.md (only FlowDiagram.tsx:13-24 types).

## 1. Journey (planner/engineer)
1. Kanban Management: create Kanban (type) + set FLOW (zone > point).
2. BOM ROUTING /master/bom/<id>: per part, add steps, each picks type -> Kanban -> details.
3. PRODUCTION ORDER: pick part (needs BOM), machine, qty, per box, date, shift -> RELEASE -> cards.
Order of dependency is 1 -> 2 -> 3 but no screen says so. Dead ends are silent.

## 2. Where it confuses (evidence)
- Step collapsed header shows only process/type label + machine (RoutingPage.tsx:417-433). Cannot see Kanban, item, qty, flow without opening each step. Header says "STEP 3" until PROCESS typed.
- One flat 2-col grid of ~14 fields per step (:480-690). PROCESS, OUTPUT, CONDITION, REMARK, DETAIL appear for every type, mixed with type-specific fields; no grouping, no required marker.
- Kanban-flow is tiny inline chips (:512-527); "กดบันทึกเพื่อดู FLOW" (:515) means a new pick shows nothing until save: feels broken.
- Changing KANBAN TYPE silently clears kanbanId (:496) and all type-specific fields stay hidden but remain in state; no warning.
- Type with no Kanban available: ComboBox just empty; no hint to create one (only a note, :502, shown while unpicked).
- Unknown/other type falls to a MATERIAL/PART B free-text branch (:620-632): legacy fields unrelated to the new model.
- WITHDRAW kind buttons reset item/coil/qty on switch (:540) without confirm.
- No whole-routing view: user cannot see the end-to-end path across steps.
- Error: load failure is one gray line, no retry (:345). Empty steps text is plain (:381).
- Phone: grid collapses to 1 col (good) but up/down/remove arrows are 3 tiny buttons; header machine hidden on phone (:425 hidden sm:inline).
- ORDER: grouped by machine; fine on phone (cards). But orders list is ungrouped by status/date; RELEASE gives no preview of which cards/flow; BOM with empty/incomplete routing only fails at RELEASE (toast error, :91/145).

## 3. Per-type step layout (3 groups, always in this order)
Header (always visible, collapsed): `[n] TYPE badge · KANBAN code · summary · FG badge · warning dot`.
Summary by type: ผลิต = machine + setup min; เบิก = kind + item code + qty; Setup = machine type + machine.
Group A WHAT (required): KANBAN TYPE (segmented 3 buttons, not Select), KANBAN (ComboBox) + read-only flow strip below (use FlowDiagram mini, see 4).
Group B BY TYPE:
- สั่งผลิต: MACHINE TYPE -> MACHINE -> STD SETUP TIME (read-only) | PROCESS | OUTPUT WIP/FG | QTY STD/CUSTOM.
- สั่งเบิก: WITHDRAW MAT/COMPONENT/SUB/FG -> ITEM -> MAT: MOTHER COIL + COIL NO (KG chip) ; else QTY MODE + QTY | PROCESS hidden (optional under MORE).
- สั่ง Setup: MACHINE TYPE -> MACHINE -> STD SETUP TIME | PROCESS; no qty, no output.
Group C MORE (collapsed by default, count badge): CONDITION, REMARK, DETAIL lines. Auto-open when it has content.
Drop MATERIAL/PART B free text branch once old data migrated (ask owner).
Rules: required fields get `*` and red outline only after first save attempt; inline message under field.
Type change with filled B fields: confirm modal "เปลี่ยนประเภทจะล้างข้อมูลของขั้นตอนนี้".
Phone: header wraps to 2 lines; move/remove into a "..." menu; Group C stays collapsed; sticky SAVE bar at bottom.

## 4. Whole-routing flow preview (reuse FlowDiagram)
- Add "FLOW PREVIEW" Card at top of ROUTING (collapsed on phone, open on desktop), above step list.
- Columns = steps in order (FlowColumn per step, FlowNode.title = TYPE + Kanban code, sub = machine/item, meta = zone > point flow, color per type: ผลิต purple, เบิก blue, Setup amber, muted = incomplete). FlowDiagram.tsx:13-14 already supports color/muted/to.
- Click node scrolls to + opens that step. Muted node + tooltip "ยังไม่เลือก Kanban" for warnings.
- Phone: vertical list of the same nodes (FlowDiagram if it wraps; else the existing numbered timeline with chips). Not verified: FlowDiagram phone behaviour.
- Fix the "save to see flow" gap: fetch flow on Kanban pick (GET by kanbanId) and drop :515 text.

## 5. PRODUCTION ORDER improvements
- Part picker shows routing status chip: READY / INCOMPLETE (n steps lack Kanban) / NO ROUTING; block save (or warn) for non-READY with link "ไปแก้ ROUTING".
- RELEASE confirm modal lists what will be made: N ใบ x steps, flow strip per Kanban; replace generic confirm (:133).
- Group toggle: BY MACHINE (now) / BY DATE; status filter chips (PLANNED, RELEASED, DONE, CANCELLED) with counts; default hide CANCELLED.
- Row: show shift as chip, released cards count + link to Kanban board; RELEASED rows show "ดูการ์ด".
- Empty copy (:187) add action: "ยังไม่มีใบสั่งผลิตในช่วงนี้ · กด + NEW ORDER".
- Error: load failure card with RETRY (also ROUTING :345).
- Busy state: RELEASE shows "..." (:239); use spinner + disable whole row.

## 6. Copy (Thai)
- Empty routing: "ยังไม่มีขั้นตอน กด + ADD STEP เพื่อเริ่ม" (keep).
- No Kanban of type: "ยังไม่มี Kanban ประเภทนี้ ไปสร้างที่ Kanban Management" + link.
- No flow: "Kanban นี้ยังไม่ได้ตั้ง FLOW" (keep, add link).
- Load fail: "โหลดข้อมูลไม่สำเร็จ ลองใหม่" + RETRY.
- Required: "กรุณาเลือก KANBAN", "กรุณาเลือกเครื่องจักร", "กรุณาเลือกรายการที่เบิก".
- Order not ready: "BOM นี้ ROUTING ยังไม่ครบ (ขั้นตอนที่ 2, 4 ยังไม่เลือก Kanban)".

## 7. Priority list
P1 Collapsed step header summary (type, Kanban, item/machine, warning dot): pure display, big win.
P1 Flow loaded on pick, not on save; flow strip as chips -> mini FlowDiagram.
P1 Group fields A/B/C per type (section 3); hide PROCESS/OUTPUT where meaningless.
P1 Routing-ready check in ORDER part picker + RELEASE confirm.
P2 Whole-routing FLOW PREVIEW card.
P2 Required markers + inline errors, type-change confirm.
P2 Order list status chips, retry on error, empty actions.
P3 Phone: "..." step menu, sticky SAVE; BY DATE grouping.
P3 Setup-order guide banner on Kanban/BOM empty states ("1 Kanban > 2 ROUTING > 3 ORDER").

## 8. A11y/motion (keep)
Step toggle already aria-expanded + inert (:403,478). Add aria-invalid + aria-describedby on errors; segmented buttons already aria-pressed (:539); badges need text not color only (type badge carries label). Keep 200ms expand, motion-reduce honored; no new entrance replays on live refresh.
