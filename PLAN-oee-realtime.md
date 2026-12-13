# PLAN — OEE - Real Time (CHR-Nexus)

Goal: FIS (MySQL .158) changes reach CHR-OEE (.56) and every open OEE screen within ~1-2 s,
with our own efficiency calculation (not FiSMaC's OEE %). CHR-Nexus DB is NOT touched.

## Rules (fixed)
- FIS MySQL = SELECT only. No triggers, no binlog/config change on .158, no writes back.
- Writes go only to CHR-OEE. CHR-Nexus DB: no new tables, no changes.
- Existing screens/systems keep working; new code is additive (new controller, new pages, sync tuned).
- Secrets stay out of git and out of chat output.

## Slice 1 — Realtime sync (hx-backend, hx-architect review)
1. `OeeSyncService` poll 5 s -> 1 s, one cheap "anything new?" probe per tick
   (MAX(INDEX_NO) of status_data_temp / jb_data / op_data / ng_data / actual_hr_data / shift_oee_*),
   pull only tables whose watermark moved.
2. `sys_sci` (live counters: current job, ACT_1..24, Target/Actual/OK/NG) -> new `Oee_Live` table in CHR-OEE,
   upserted only when a row's checksum changes (1 s). Dimension tables stay 5 min.
3. Open status row (status_data_temp, TIME_END moves) -> upsert by INDEX_NO, not insert-only.
4. After each write: `LiveBus.Publish("oee")` -> every open OEE screen refetches only what changed.
5. Catch-up: first start brings CHR-OEE to current, then 1 s loop.
   Load budget: 1 probe query/s on .158 + small deltas; no full scans.

## Slice 2 — Our own metrics (backend, API `/api/oee/*`, read CHR-OEE only)
- Availability = RUN time / (shift time − PLAN DOWNTIME − BREAK − POWER OFF)  (from status_data)
- Performance  = (pcs × job CT) / RUN time                                    (jb_data / Oee_Live)
- Quality      = OK / (OK + NG)                                               (ng_data + counts)
- OEE          = A × P × Q — computed by us; FiSMaC OEE % columns are never shown.
- Only machines/jobs that really moved in the window count (no idle "0 %" noise).
- Endpoints: dashboard (period + group/machine filter), machine/{id} live, groups live, drill-down (NG by reason / job / machine; OK by job / machine).

## Slice 3 — UI (frontend / hx-frontend, designer first)
Sidebar (system OEE): DASHBOARD · MACHINE RESULT · GROUP MONITOR. Launcher card label -> "OEE - Real Time".
1. DASHBOARD — STOCK INTELLIGENCE layout + Reveal motion, one page with view switch:
   OVERVIEW · IMPROVE (worst group / machine / job, loss Pareto) · NG (by reason, job, machine, trend) · OK (by job, machine, trend).
   KPI cards, click any bar/slice -> drill-down drawer. Responsive desktop/tablet/phone.
2. MACHINE RESULT — machine picker (ComboBox), live status, current stop + timer, job card, A/P/Q (ours),
   hourly plan vs actual, shift timeline, state donut.
3. GROUP MONITOR — group picker, machine cards grid (status color, job, target/actual/diff, stop time),
   timeline strip 20:00-08:00 / 08:00-20:00, our A/P/Q/OEE bars.
Performance: transform/opacity only, memo rows, update changed cards only, timers paused off-screen.

## Slice 4 — Verify, review, release
- tester: metric formulas (unit tests), sync probe/upsert.
- hx-monitor: MySQL vs CHR-OEE row counts + watermark lag < 2 s.
- reviewer + hx-security (sonnet): SQL injection, secret handling, load on .158.
- `dotnet build`, `tsc`, `eslint`, `next build`, browser check all 3 pages + phone size.
- feature/oee-realtime -> merge --no-ff -> push main -> copy to .56 (cmp). Handbook history row, DB artifact (Oee_Live table), skill notes.
- นนท์ puts connection strings on .56 + runs deploy-pm2.cmd and tests.

## Team
hx-architect (opus) sync design · hx-backend (sonnet) slices 1-2 · designer (sonnet) DESIGN-oee.md ·
frontend (sonnet) slice 3 · tester / reviewer / hx-security / hx-monitor (sonnet/haiku) slice 4.

## Undo
Revert merge commit; `Oee_Live` drop script (rollback file); sync poll back to 5 s via constant.

## Facts verified on source data (2026-12-13, SELECT only) — every agent reads this
- Machine key = `"{PDT_IP}-{PDT_ID}"`. `sys_sci.[Index] = (PDT_IP-1)*12 + SCI_NO`. Active machines = sys_sci.Enable=1 AND PDT_NAME not '"-"'/'' (≈23).
- Group = converter (PDT_IP): 1 = PRESS 1, 2 = PRESS 2 / PIPE, 3 = ASSY (sys_sci.LINE_NAME is '-', unusable). Names live in one constant map.
- Shifts: DAY 08:00-20:00 (PDT_SHIFT 1), NIGHT 20:00-08:00 (PDT_SHIFT 2, PDT_DATE = start day).
- `status_data` / `status_data_temp`: one row per COMPLETED state (TIME_START..TIME_END, STOP_CODE); rows are immutable. The current open state is NOT in DB:
  current state "since" = last TIME_END of that machine. Codes: 0 Run, 1 BREAK DOWN, 2 SET UP, 3 QUALITY, 4 PM, 5 MATERIAL, 6 TOOLING, 7 METHOD,
  15 PLAN DOWNTIME, 16 NO INPUT, 17 BREAK TIME, 18 POWER OFF. Colors: stop_map.COLOR_ON (VB BGR int -> #RRGGBB = swap R/B).
- Pieces per hour: `actual_hr_data` 1 row per machine per shift, T1..T13 = pcs per hour from shift start (T1 = 08-09 / 20-21), TP1..TP13 = plan.
  The row is created at shift start and UPDATED in place during the shift (mutable!).
  Live: `sys_sci.ACT_1..24` = pcs per hour, `ACTT_n` = END of that hour (slot with old date = not reached yet). PLAN_n = plan.
- Job: `shift_oee_all_data` hourly snapshot per machine: TRIM(JOB_ORDER), PART_NO, PART_NAME, CYCLE_TIME (sec), JOB_TARGET, JOB_ACTUAL, JOB_NG, JOB_START_TIME, OPERATER.
  Latest row per machine = current job. `jb_data` = closed jobs only (TARGET, ACTUAL, NG, OK_NEW, CT, TIME_START/END).
- NG: `ng_data` (TIME_START, JOB_ORDER, NG_CODE, NG_QTY, PDT_*) -> name `ng_map.DESC` by CODE. OK = pcs - NG.
- Thai text in ng_map / op_map / names is TIS-620 bytes stored as latin1: decode with `Encoding.GetEncoding(874).GetString(Encoding.Latin1.GetBytes(s))`
  when every char <= 0xFF and some char >= 0xA1 (register CodePagesEncodingProvider once).
- FiSMaC OEE columns (AVA/PFM/QUA/OEE) are NEVER returned to the UI.

## Our metrics (backend computes, per machine x window, window clipped to rows)
- totalSec = window length (or until now); excludedSec = codes 15+17+18; plannedSec = totalSec - excludedSec
- runSec = code 0; A = runSec / plannedSec
- pcs from hourly counts in window; idealSec = pcs x CT (CT from current/closed job of that hour); P = min(idealSec / runSec, 1.5) (cap, flag >1 as "CT ผิด?")
- Q = (pcs - ng) / pcs; OEE = A x P x Q. Machines with pcs=0 AND runSec=0 in window are "IDLE" and left out of averages.
- Group / plant values = time-weighted (sum of seconds and pieces), not average of percentages.

## API contract (CHR.Nexus.Api, route api/oee, right = Me.CanViewOee, read CHR-OEE only via ConnectionStrings:OeeDest)
- GET api/oee/live -> { now, syncAt, lagSec, groups:[{id,name}], machines:[{ key,name,group, state:"RUN"|"STOP"|"IDLE",
    lastCode,lastName,lastColor, since, job:{order,partNo,partName,ct,target,actual,start}|null, operator,
    shift:{a,p,q,oee,runSec,plannedSec,pcs,ng}, hourly:[{end,plan,actual}] }] }   // state RUN = pcs moved in last 2 min or lastCode 0 ended < 60 s ago
- GET api/oee/machine/{key}?date=yyyy-MM-dd&shift=1|2 (default = current shift) -> { machine, kpi:{a,p,q,oee,runSec,plannedSec,totalSec,pcs,ok,ng},
    states:[{code,name,color,sec}], timeline:[{from,to,code}], hourly:[{end,plan,actual}], jobs:[{order,partNo,partName,ct,target,actual,ng,start,end}], ng:[{code,name,qty}] }
- GET api/oee/group/{group}?shift=current -> { group, from, to, machines:[ same as live item + timeline:[{from,to,code}] ] }
- GET api/oee/dashboard?from=yyyy-MM-dd&to=yyyy-MM-dd&group=&machine= -> {
    kpi:{a,p,q,oee,pcs,ok,ng,ngPct,runSec,plannedSec,lossSec,machines},
    trend:[{day,a,p,q,oee,pcs,ok,ng}], byGroup:[{group,name,a,p,q,oee,pcs,ng}], byMachine:[{key,name,group,a,p,q,oee,pcs,ng,runSec,lossSec}],
    loss:[{code,name,color,sec}], byJob:[{order,partNo,partName,machine,pcs,ok,ng,ngPct}],
    ng:{byCode:[{code,name,qty}], byMachine:[{key,name,qty}], byJob:[{order,partNo,qty}], trend:[{day,qty}]},
    ok:{byMachine:[{key,name,qty}], byJob:[{order,partNo,qty}], byPart:[{partNo,partName,qty}], trend:[{day,qty}]},
    improve:[{level:"group"|"machine"|"job", key,name, score, oee, topLoss:{code,name,sec}, ngPct, reason }] }   // ranked worst first, reason = Thai text
- GET api/oee/drill?kind=ng|ok|loss&key=<code|machine|job>&from&to -> { rows:[{time,machine,job,partNo,code,name,qty,sec}] } (max 500)
- Live: sync publishes LiveBus topic "oee" on every change; pages useLive(["oee"]). Answers cached 1 s (dashboard 5 s).
