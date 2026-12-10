# ANALYSIS-1209: BOM -> Kanban -> PRODUCTION ORDER (design review, 2026-12-07)
Architect (opus) + designer review, read-only. Direction (นนท์): Kanban Management owns the FLOW, Zone = points only, BOM step = process details + picks an existing Kanban (script 140), PRODUCTION ORDER releases cards. UX details: DESIGN-1209.md.

## Who owns which fact (target)
| Fact | Owner | Duplicates today |
|---|---|---|
| Part | Nexus.Parts | Kanbans.PartA/PartNo/KanbanName text copies |
| How a part is made | Bom.Products + Bom.Steps | PP MachineParts.ProcessCode |
| Flow | Kanban.FlowSteps (free strings, no FK) | unused now: Bom.Steps.ZoneID/StationID, Bom.Products.FinalID, Workstations.NextZoneID |
| Flow of a released order | Kanban.OrderSteps snapshot | - |
| Machine | no master key: Master.Machines, ProductionPlan.Machines, Workstations.MachineCode, Bom.Steps.Machine, ProdOrders.MachineCode (text) | |
| Per box | Parts.PackSize -> Kanbans.PerBox -> order override -> Orders.PerBox | Bom.Products.PerBox |
| Card count | Kanban.Formulas + Kanbans.FormulaID (release v2 uses the Kanban's own formula) | |
| Coil | Nexus.Coils (stock) | Bom.Steps.MotherCoil/CoilNo (consumable stored in master data) |
| Actual qty | Kanban.CardStepPcs FG/NG per card | PP DailyActuals, WOF (no link yet) |

## Flow today and gaps
1. PLAN: machine is a planning label only, never reaches the cards.
2. RELEASE v2: one Kanban order per distinct PRODUCTION/SETUP step Kanban (its flow + formula), 1 card per WITHDRAWAL step. Step Kanbans locked in ID order.
3. STATION SCAN: safe optimistic advance; last step sets card DONE.
4. ORDER DONE: not defined (nothing sets ProdOrders DONE).
5. Actual qty back to plan / WOF: missing (no roll-up of CardStepPcs per order).
6. MAT: whole coil weight; coil fixed in BOM -> every order re-withdraws the same coil, no stock/reservation check.
7. A PRODUCTION Kanban shared by several parts/BOMs mixes FG accumulation / pull receipts.
8. Cancel is all-or-nothing while every card is QUEUE (hard-deletes Kanban orders). No re-release / release-more.
9. A Kanban can get orders from both pull (Rules/Receipts) and PRODUCTION ORDER.

## Risks (ranked)
1. Release writes live shop-floor cards on shared manual Kanbans -> test first with a test part.
2. Lock contention with FG scans (mitigated: sorted UPDLOCK on step Kanbans).
3. Flow strings without FK: release refuses a Kanban with no flow; inactive points not re-checked.
4. PRODUCTION step may pick another part's Kanban (cards show that part).
5. Deleting a Kanban used by a BOM step is blocked by FK (generic error).
6. Coil double-use, KG vs pcs.
7. No machine master key (matters when WOF uses it).

## Roadmap (small slices)
1. S1 done: release v2 on step Kanbans (script 140).
2. S2 hide unused UI: Workstation NEXT ZONE (columns stay).
3. S3 order progress: cards done/total + FG/NG pcs, COMPLETE when all PI cards DONE.
4. S4 part rule: PRODUCTION step Kanban must be the BOM part or its PART B (warn/block).
5. S5 machine list = PI step machines + PP MachineParts; show STD CT.
6. S6 coil chosen at order/store time, BOM keeps only the MAT item.
7. S7 CLOSE REMAINING / RELEASE MORE (removing QUEUE cards = delete -> needs approval).
8. S8 actual qty to WOF / PP (separate plan).
9. Cleanup (needs approval): drop unused columns of 139, hidden BOM{id}-* masters (none exist).

## UX (designer, DESIGN-1209.md)
- Collapsed step header: type badge + Kanban code + machine/item + qty + warning dot.
- Step form in 3 groups: WHAT (type + Kanban + flow) / BY TYPE / MORE (condition, remark, detail); required markers; confirm before a type change clears fields.
- Whole-routing FLOW PREVIEW (FlowDiagram), click to jump to a step.
- PRODUCTION ORDER: READY / INCOMPLETE chip in part picker, release confirm lists cards + flows, status filter chips, empty state; phone: sticky SAVE bar.

## Open questions for นนท์
1. PRODUCTION step Kanban of another part: allow or block?
2. Several PRODUCTION steps with different Kanbans: cards on each (current) or only the first?
3. Order PER BOX may override the Kanban PER BOX? (current: yes)
4. ORDER DONE: automatic when all cards DONE, or a leader confirms with actual qty?
5. Coil: chosen in BOM (current), at release, or at the store scan?
6. Pull (Rules/Receipts) + PRODUCTION ORDER on the same Kanban: keep both?
7. Order machine: label only, or pre-assign cards to that machine?
