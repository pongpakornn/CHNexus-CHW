# PLAN: Production Planning System (MANUFACTURING)

นนท์ 2026-11-30. Rename "Production Scheduling & Work Order" to **Production Planning System**, a menu group like KANBAN, built from the 7 reference screenshots (old PPS web app), in CHR-Nexus house style.

## Menu (MANUFACTURING sidebar, group like Kanban)
PRODUCTION PLANNING SYSTEM
- DASHBOARD: Gantt schedule (pic 1-2)
- WORK ORDER: create / edit production order (pic 3-4)
- MACHINE DOWNTIME: plan down (pic 5)
- PLAN STATUS: status names + colours, editable (pic 6-7)

## Data already in CHR-Nexus (read, reuse)
| Need | Source |
|---|---|
| Machines (111, by dept / group) | ProductionPlan.Machines |
| Parts per machine, cycle time, pcs/stroke | ProductionPlan.MachineParts (CycleTime -> "= 60.00 second/item") |
| Part no. / name / Part A | Nexus.Parts |
| Kanban + kanban code | Kanban.Kanbans |
| Stock MIN / MAX of the part | Nexus.PartStocks (STORE-FG) |
| Break times (12:00-13:00, 00:30-01:30) | Master.CompanyBreaks (empty now, seed) |
| Planner | Nexus.Users |

## New tables (schema MFG, add-only script 102 + rollback)
- MFG.PlanStatus (StatusID, Name, Color, SortNo, IsSystem): seeded with the 10 statuses of pic 6 (Efficiency 92-100 / 70-91 / 0-69, Change Mold, Trial, PM, Plan Down, Mold Setup Waiting, Planning (No Actual), Draft)
- MFG.WorkOrders: machine, planner, part (+ related part optional), kanban, qty, batch no. (auto 26WO...), setup option (NONE / SETUP 30 min / COLOR 50 min / TRIAL), setup start-end, production start-end (auto from qty x cycle time, skipping breaks), status, actual qty, created/updated by + log
- MFG.Downtimes: machine, types (Machine Maintenance, Robot Maintenance, Machine Breakdown, Tooling Breakdown, ไม่มีพนักงานเข้าเครื่อง, No Order, ไม่มี packing, ไม่มี Component, Production Trial, New Model Trial), begin, end, created by
- Rule (pic 4-5): a work order / downtime may not overlap another task on the same machine -> Thai error

## Permission
New SystemID MFG_PLAN (view) + MFG_PLAN_EDIT (create / edit) registered in UserAdminService + UserSession + MeDto, added to PermissionModal under MANUFACTURING. Enforced in the API, every write logged.

## Dashboard (pic 1-2, house table look of Delivery Schedule / Workload)
Filters: date range · machines (multi) · planner · SEARCH. Rows grouped by machine "1201 (4)", each with Down Time row + work orders (PART, START, END, HRS, QTY); 30-min time grid, break columns hatched, NOW line, bars coloured by PlanStatus, click a bar = open the work order. Realtime via useLive, Reveal motion, phone = cards per machine.

## Slices (each shippable)
1. DB script 102 + permissions + menu rename (backend opus: schema + permissions)
2. PLAN STATUS page (frontend sonnet)
3. WORK ORDER form + API: overlap check, auto end time, batch no. (backend opus + frontend sonnet)
4. MACHINE DOWNTIME form + API
5. DASHBOARD Gantt (frontend sonnet)
Review: reviewer (sonnet) each slice, security (opus) on slice 1 + 3 (permissions / writes).

## Open questions for นนท์
- The message was cut at "เพียงแต่ว่าเบื้อง..." (what was the rest?)
- First round: design only with sample data, or working with the database?
