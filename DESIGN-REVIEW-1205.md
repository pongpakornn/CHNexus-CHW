# DESIGN-REVIEW-1205 (read-only, code + CSS only, no browser, no git diff)

Method: read each file in full or by grep. `git diff` was NOT available (no Bash tool), so I reviewed the current file state, not only changed lines.
Paths are under `frontend/src/app/(app)/`. Contrast figures are my estimates, not tool-measured.

## MUST-FIX (ranked)

1. Colour collisions in the dashboard breaks the "colour = meaning" rule
   - `mfg/dashboard/Insights.tsx:27-28,206` · `groupColor` takes `PAL[0..7]` by group order. `M/C BREAK DOWN` = #2563eb, which is the same as `MODE.CHANGEOVER` #2563eb (`facts.ts:36`). Both appear in ONE BarList (`LOSS BY OEE GROUP`, `k:` rows use MODE colours). `QUALITY DOWNTIME` = #ec4899, which is also the NG and QUALITY colour. Violet / indigo / navy neighbours in `PAL` are hard to tell apart.
   - Fix: a fixed `GROUP_COLOR` map with 8 distinct hues that avoid green #16a34a, red #dc2626, amber #d97706 (status) and pink #ec4899 (NG). For the `k:` rows use a hatched or grey bar (`#94a3b8`) with a "ไม่ระบุสาเหตุ" label instead of the MODE colour.
   - `OEE BY POINT` (`Insights.tsx:104`) paints every bar PAL[0] blue, the same as the AVAILABILITY ring and CHANGEOVER. Use the accent/navy `#1b3fae` for "magnitude" bars.

2. Contrast fails (white or coloured text on a coloured fill), `<4.5:1` at 10-12px
   - `cims/store/FlowStatus.tsx:50` · active tab = white on #f59e0b (~2.1:1) and white on #22a559 (~3.1:1). Fix: SENT `bg-[#b45309] text-white` (5:1) or keep amber with `text-[#3b2300]`. READY `bg-[#15803d]` (5.0:1).
   - `mfgdash.css:344` `.md-rank` white on a gradient of #16a34a / #0ea5e9 / #ec4899 (~2.8-3.5:1). Fix: `color:#fff` only for darkened `--c`, or use `color: var(--ink)` on a `color-mix(in srgb, var(--c) 18%, #fff)` fill.
   - `mfgdash.css:101,102` `.md-mode` BREAK #d97706 text on a 12% tint (~3:1) and the same pattern in `Workstation.tsx:222` (`stateText` pill). Fix: text `color-mix(in srgb, var(--c) 70%, #000)`.
   - `board.css:71-79` `.kbb-sw` "ON" white 10px on #487bdb (~4.1:1). Use #2f5fc4.
   - `planning.css:26` and `PlanningDashboard.tsx:281` Down Time white on #8a8892 (~3.4:1). Use #5f5d68.

3. Touch targets under 44px on the shop-floor screens
   - `board.css:414-417,438-440` `.kbb-go` 38px, `.is-back` (เรียกกลับ) 32px. Fix: `min-height:44px` for both (the recall button sits right under สั่งผลิต, so also keep `margin-top:8px` to avoid mis-taps).
   - `workstation.css:176-180` `.ws-sc-go` 36px. Fix: `min-height:44px`.
   - `workstation.css:100-105` `.ws-fold-btn` 36px, so `width/height:44px`.
   - `board.css:36-41` `.kbb-btn` (NOW / TODAY) is about 28px, `padding:12px 16px; min-height:44px`.
   - `FlowStatus.tsx:49` tabs about 30px, `py-3` or `min-h-11`.
   - `Insights.tsx:185` heatmap cells are about 22px on a phone (min-w 620 / 24). Acceptable as a read-only chart, but the click-to-filter has no larger alternative; add `min-w-[760px]` or a text list in the table view.
   - `.md-chip` is about 24px, so give it `min-height:36px` (and 44 on `pointer:coarse`).

4. Hidden-but-focusable strip, `workstation/Workstation.tsx:769` + `workstation.css:88-99`. When the board is folded (`0fr`), the cards and their buttons stay in the tab order and screen-reader tree. Fix: add `inert={!stripOpen || undefined}` (or `visibility:hidden` after the 0.35s transition) on `.ws-fold-in`.

5. A mis-tap writes data
   - `ReasonPicker.tsx:87` `onDoubleClick` commits an NG reason straight away (NG +1 and a stock-affecting log). On a tablet a fast second tap does this by accident. Fix: remove `onDoubleClick`; keep select + the 48px confirm button.
   - `Workstation.tsx:832` FG FULL BOX is one press for a whole box with no confirm (the confirm helper exists at line 566). Fix: confirm "ผลิตครบกล่อง {perBox} ชิ้น ?" or a 3-second UNDO toast.

6. Order card is invalid HTML + nested interactive, `Insights.tsx:331-370`. A `<button>` holds `<div>` and `<p>`, which is invalid and screen readers read the whole card as one name. Fix: use `<article>` with `role="button" tabIndex=0` + onKeyDown (Enter/Space), or a stretched `<button>` inside the title row with `::after{inset:0}`. Keep `aria-pressed`.

7. Errors and staleness
   - `MfgDashboard.tsx:503,347` and `KanbanBoard.tsx:547` show the raw `err.message` (maybe English) in `<Empty>`, with no retry. Fix: Thai text "โหลดข้อมูลไม่สำเร็จ" + `RETRY` button.
   - After the first load, a failed live refresh only calls `setErr` and nothing renders it, so the board shows stale numbers silently. Fix: a `.kbb-warn` style banner "ข้อมูลอาจไม่ล่าสุด · เชื่อมต่อไม่ได้ ลองใหม่อัตโนมัติ" when `data && err`.

8. Phone Gantt shows status only by colour, `PlanningDashboard.tsx:286`. The card has only a 6px left border. Fix: add the status name as text (`planning.status(o.statusId)?.name`) as a small pill. Also the Gantt bar `role="link"` (line 121) needs `:focus-visible` (`.pg-bar:focus-visible{outline:2px solid #2563eb;outline-offset:2px;z-index:6}`) and Space handling is not needed for links.

## NICE (ranked)

9. SHOW mode, `KanbanBoard.tsx:488-530`: auto-scroll ignores `prefers-reduced-motion` (add `window.matchMedia(...)` and keep the page still, only follow NOW). It has no visible "paused 5s" state; tell the user with a small `PAUSED` badge. `.kbb-show` and `.kbb-btn` have no `:focus-visible` outline (`outline:2px solid #4c1d95;outline-offset:2px`). The ON/OFF switch is `aria-pressed` on a button; `role="switch"` + `aria-checked` is clearer.
10. `FlowStatus.tsx:58` `role=tablist/tab` without arrow-key handling or tabpanel; use `role="radiogroup"/radio` or `aria-pressed` buttons. 3 tabs on a 360px phone are tight: add `flex-wrap` or `overflow-x-auto`.
11. `ReasonPicker.tsx:75` the same role=tab problem. If `reasons` loads as `[]` (script 128 not run) it shows "ไม่พบสาเหตุที่ค้นหา", which is the wrong message. Show "ยังไม่มีรายการสาเหตุ · แจ้งผู้ดูแล" when `reasons.length===0 && !q`. Load failure: `reasons===null` forever shows "กำลังโหลด..."; add a timeout/error state.
12. `DetailTable` (`Insights.tsx:412-440`) is a scroll box on a phone, not cards, and its `<td>` has no `data-label`. House rule = cards on phone: add `data-label` to each `td`, wrap in `FitTables` or `data-stack`. `LIMIT=300` text is Thai and good.
13. 100+ point tiles: each `<Elapsed>` runs its own 1s `setInterval` (`MfgDashboard.tsx:79`). 100 timers re-render 100 tiles per second; share one ticker (a context or one `useSyncExternalStore`).
14. `Insights.tsx:18-21` `deepEq` runs `JSON.stringify` on every prop for each section on every live answer (`facts` is large). Compare by reference after `mergeFacts` already keeps unchanged objects; use `JSON.stringify` only as a fallback for small slices.
15. Heatmap `Insights.tsx:177` makes 15x24 = 360 tab stops. Make rows `tabIndex=-1` with one roving tab stop, or skip disabled cells (already `disabled`, good).
16. Planning Gantt: 100 press machines render all rows even when empty (`PlanningDashboard.tsx:90-91`), about 3,600px of mostly empty rows. Add a `SHOW EMPTY` toggle (default off) or collapse empty machines to a one-line row. Machine popup `.pg-ms-pop` has no Esc / focus return. `MACHINE GROUP` changes `allCodes` immediately but the Gantt only on SEARCH; fine, but label the button "SEARCH" with a dirty state.
17. Plan Status (`StatusPage.tsx`): colours are user-chosen and can duplicate, or clash with reserved status colours (green / red / amber). Warn on a duplicate hex (`errColor`) and show a live preview chip with the legend text colour from `ink(c)`. Row buttons `px-2 py-1 text-xs` are about 28px (desk page, so acceptable). DELETE of a status that WOs use has no usage check in the UI; I did not verify the store.
18. Scanner RETURN modal (`ScannerPage.tsx:873-879`) is good: radiogroup, remembered default, Thai text. Check `ChoiceCard` has `role="radio"` + `aria-checked` (I did not open it). Emoji icons are `aria-hidden`, good.
19. Stack card (`board.css:328-336`): the stacked-paper shadow uses 6px margins so neighbouring stacks look touching at 3 or more cards per column; fine. `x N ใบ` is a good Thai count. The `เรียกกลับ` danger confirm (`KanbanBoard.tsx:362-366`) is correct and double-click-safe (`busy` ref).

## Checked and OK
- One curve `var(--ease-drop)` and CSS-only motion in all reviewed CSS; transform / opacity / grid-template-rows only. `.md-chip/.md-top/.md-ord` and `.ws-*` have reduced-motion blocks. `.kbb-btn` and `.md-back` transitions have none (minor).
- No horizontal page scroll: Gantt, strip, heatmap and `.md-log` (min 560) all scroll inside their own box.
- Live refresh: dashboard keeps unchanged slices (`mergeOverview`), flashes only changed cards, burst coalesced to 1.5s; StripCard memo compares card identity. No scroll jump found in code; SHOW writes `scrollTop` itself only while not paused.
- Labels UPPERCASE English, messages Thai; empty states present for orders, points, detail, strip, Gantt.

## Not checked
No browser: real widths, wrapping of long Thai part names (truncate is used almost everywhere, so low risk), z-index of the sticky bar against the Select dropdown, `Reveal`/`si-*` replay behaviour (`IntelCharts`, `reveal.css` not opened), `ChoiceCard`, `PillSwitch`, `KpiCard` internals, backend. `git diff` unavailable, so some noted lines may be pre-existing, not new.
