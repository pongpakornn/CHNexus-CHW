# PLAN — Kanban › หน้างาน (Workstation)

Port of flow-master `/workstation` (github pongpakorn-4/flow-master, src/routes/workstation.tsx) into CHR-Nexus, house style.
นนท์ 2026-11-30: "อัพเดทเพิ่มเติมเข้ามาให้หน่อย ใช้ Style ให้เป็นรูปแบบเดียวกันกับระบบ".

## What it does (same as flow-master)
- Pick a production order (สั่งผลิต) that still has cards not DONE, then a station = one step of its flow (chips 1..N, ✓ when every card passed it).
- A step can work only when every card has passed the previous step (else "รอจุดก่อนหน้า · ค้าง X ใบ").
- START (F): mode RUN. Time waiting before start = IDLE (lost) — step 1 counts from the order's PlannedStart.
- UPDATE FG (F) / UPDATE NG (N): the first queued card of this step moves to the next step (last step = DONE). Run time of that card is logged.
- BREAK (B) toggle · REPAIR (M) with reason (คุณภาพ (Quality), Robot, เครื่องจักร, แม่พิมพ์ / Jig, วัตถุดิบไม่พอ, ไฟฟ้า / ลม, อื่นๆ + note) / repair done · CHANGEOVER toggle. Each mode's time is logged by kind.
- Right panel: time efficiency %, FG / NG, yield %, time split (donut + bars), cards passed per step, average cycle per card.
- Steps can be production zones or LINE-SIDE STORE / FINAL steps — same mechanic.

## Data (database/nexus/105_Kanban_Workstation.sql, add-only, CHR-Nexus only + rollback)
- Kanban.StationState: OrderID, StepSeq (1-based), Mode (IDLE/RUN/BREAK/REPAIR/CHANGEOVER), ModeSince DATETIME, Reason NVARCHAR(200) NULL, UpdatedBy, PK (OrderID, StepSeq). Timers survive refresh / other screens (elapsed = server now - ModeSince).
- Kanban.WorkLogs: LogID, OrderID, StepSeq, Kind (RUN/BREAK/REPAIR/CHANGEOVER/IDLE), Seconds INT, CardID NULL, Reason NULL, CreatedBy, CreatedAt.
- Kanban.CardMoves: MoveID, CardID, OrderID, StepSeq, Result (FG/NG), CreatedBy, CreatedAt.
- Existing Kanban.Cards: Status QUEUE → RUNNING (after step 1) → DONE, StepIndex = steps passed.

## Rights
New SystemID `MFG_WORKSTATION` "Manufacturing › Workstation (หน้างาน)": VIEW = open · ADD = start / update / break / repair / changeover.
Registered in UserAdminService (Systems + PermGroups MANUFACTURING), UserSession, MeDto, PermissionModal (MFG ids), menu.

## API (Controllers/Mfg/WorkstationController.cs, route api/mfg/workstation)
- GET  `orders` → [{ orderId, kanbanCode, name, partId, partA, perBox, cards, plannedStart, steps:[{seq, zone, point}] }]
- GET  `{orderId}/{seq}` → { order (as above), seq, total, passed, queue, pendingBefore, locked, current:{cardId, no}|null,
        state:{mode, since, reason}, serverNow, stats:{run, brk, repair, changeover, idle, fg, ng}, passedPerStep:[n...] }
- POST `{orderId}/{seq}/start`
- POST `{orderId}/{seq}/update`  body { result: "FG" | "NG" }
- POST `{orderId}/{seq}/mode`    body { mode: "RUN" | "BREAK" | "REPAIR" | "CHANGEOVER", reason? }
  Every POST returns the same object as GET. Card picked server-side with UPDLOCK (two tablets cannot move the same card).
  Thai error messages. Every write → WorkLogs/CardMoves + Activity Log. LiveBus publish so Kanban Board / Dashboard refresh.

## UI (frontend/src/app/(app)/mfg/kanban/workstation/)
House style like Kanban Board / Dashboard (white cards, house Select / Modal / toast), big touch buttons for tablets,
keyboard F / N / B / M, timers tick from server `since`, useLive refresh, responsive desktop / tablet / phone.
Menu: Kanban group → "หน้างาน (Workstation)".

## Team
- backend (opus: permissions + production data): script 105 + rollback, controller/service, rights registration (backend side).
- frontend (sonnet): page, menu, PermissionModal MFG ids, MeDto/session flag on the client.
- main: run script (dry-run first), review, build, release.
