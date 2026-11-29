# PLAN: Realtime row-level updates (CHR-Nexus)

## Goal
When the shop floor writes data, every open screen updates right away, and only the changed rows, cards or cells.
No scroll jump, no lost focus or typing, no flicker, no entrance animations playing again. Smooth on low-spec PCs.
No extra load on the DB server or on other systems (ERP .10 / StorePC / EDP_SYSTEM are read-only).

## Current state (audited)
Transport: one long-poll per tab, `GET /api/live/wait?topics=..&v=..` (frontend/src/lib/live.ts:43). The server holds it
up to 20 s (LiveController.cs:28) and replies `{v, boot, changed[]}` with topic names only, no ids.
- `LiveBus` = per-topic version + one shared TCS wake-up (LiveBus.cs:11-44). It keeps no event history.
- `LivePublishMiddleware`: any successful non-GET `/api/*` publishes topic = first route segment, plus `data` and `log`.
  Areas in `NoDataAreas` (edp, pcwof, logistics, chem...) skip `data` (LiveBus.cs:153,169-173).
- Explicit publishes: `pp`, `chem`, `master`, `minreport`, `forecast`, `layout`, `users`, `store:{id}` (grep LiveBus.Publish).
- `LiveWatcher` polls a change token every 1-2 s for each store someone has open, then publishes `store:{id}`
  (LiveBus.cs:81-142). It also catches external StorePC writes.
- Client: dedupes callbacks, one rerun if busy (live.ts:98-113), fireAll on reconnect/restart/tab return (live.ts:54,81).
  `sameData()` skips setState when the JSON is identical (live.ts:137).
- Permissions: the event carries no data. Every refetch goes through the normal permission-checked GET.
  `store:{id}` watch is gated by CanViewStock (LiveController.cs:24).
- Load smell: each `/wait` call runs `StockService.GetStock(id)` (a DB read) for every `store:` topic, every 20 s per tab (LiveController.cs:23).

| Screen | File:line | Topics | Reaction on event | Row-level? |
|---|---|---|---|---|
| Store table (Max-Min view) | cims/store/StockTable.tsx:239-286 | store:{id} (+10 s) | `/numbers?token` diff, merges only changed rows, flashRows | YES (reference pattern) |
| Store cards | cims/store/StockCards.tsx:78 | data, store (+15 s) | full load | no |
| Max-Min | cims/max-min/MaxMinPage.tsx:111-119 | data, store:{stk} (+15 s) | token check, then full `load(true)` | no |
| Multi-Scanner | cims/scanner/ScannerPage.tsx:260-269 | data (+10 s) | loadContext + loadToday on ANY write anywhere | no |
| Product Control (Inventory) | master/product/InventoryPage.tsx:185-209 | products | full page reload, setRows always | no |
| Dashboard cards | cims/dashboard/DashboardPage.tsx:66-82 | data, store (+10 s); charts 60 s poll | setCards always | no |
| EDP Planning | edp/planning/EdpPlanning.tsx:79-103 | edp (+30 s) | setData always (no sameData) | no |
| EDP Plan Setting / Submission / Graph | edp/plan-setting/PlanSetting.tsx:132; edp/submission/PlanSubmission.tsx:157 (+2 setIntervals 159,171); edp/graph/ProductionGraph.tsx:162 | edp | full load, skipped while dirty/editing | no |
| WOF plan | pc/wof/WofPlan.tsx:67-112 | pcwof | full load + sameData, skipped while typing | no |
| WOF list / dashboard | pc/wof/WofList.tsx:56; pc/wof/dashboard/WofDashboard.tsx:68 | pcwof (+60 s) | full + sameData | no |
| Kanban (all tabs) | mfg/kanban/shared.tsx:95-112 | kanban | full `/kanban` + sameData (one blob for every tab) | no |
| Delivery Schedule | logistics/delivery/DeliveryPage.tsx:156-177 | logistics | full + months refetch, setData always | no (rows memo'd :35,73,352) |
| PR / Pick List | cims/pr/PrPage.tsx:103; cims/pick-list/PickListPage.tsx:130 | data (+15 s) | full on any write | no |
| PP / Workload / PP dash | pp/shared.tsx:52; pp/capacity/workload/wl.ts:185; pp/dashboard/DashSections.tsx:41 | pp, forecast, maxmin (+60 s) | full + sameData | no |
| Chem x4, Master pages, Forecast, Layout, Users, Activity log | chem/*, master/*, admin/users/* | own topic | full (most use sameData) | no |
| Notifications (bell, Min*, Edp, Chem, Pcwof hosts) | components/notifications/* | minreport, pcwof, edp, chem + 60-300 s polls | full count reload | n/a (small) |
| Chat (Direct/Support) | components/chat/DirectChat.tsx:88,95; SupportChat.tsx:153,160 | **poll 4-6 s only** | poll | polling |
| BugLog button | cims/activity-log/BugLogButton.tsx:50 | poll 30 s | poll | polling |
| No realtime found (not opened in depth) | pc/setup-flow, master/workdays, admin/access, admin/setup/[slug], cims/forecast, mfg/[slug] | - | - | unchecked |

Main problems: (1) the events carry no ids, so every screen refetches the whole list. (2) Several screens call setState
even when the data is the same, which re-renders and replays animations. (3) The `data` topic is broad: Scanner, PR and
Pick List refetch on every write in the plant. (4) Fresh objects for every row break `memo`.

## Target design
Keep the long-poll. It works through the Next proxy and IIS, needs no new dependency, and the client is already solid.
Only the payload changes.

### Backend contract
```
GET /api/live/wait?topics=a,b&v=123
-> { v: 130, boot, changed: ["kanban","store:3"], ids: { "kanban": ["17","18"], "store:3": null } }
```
`ids[topic] = null` means "unknown, do a full reload". That covers external StorePC changes, writes without marks,
buffer overflow, and a stale `v`.

```csharp
// LiveBus: add a ring buffer of the last 1000 (ver, topic, id) entries; ChangedSince also returns ids per topic.
public static void Publish(string[] topics, IReadOnlyCollection<string>? ids = null);   // ids null = unknown
public static Dictionary<string, List<string>?> IdsSince(long v, IEnumerable<string> topics); // v older than buffer -> null
// Controllers mark keys; the middleware publishes them (one line per write endpoint, no extra query):
public static class LiveIds { public static void Mark(HttpContext c, params object[] keys) => /* Items["live.ids"] add */; }
// LivePublishMiddleware: ids = ctx.Items["live.ids"] as List<string>; LiveBus.Publish(topics, ids);
```
- Keys = the entity key the screen already uses for its rows (Kanban id, WOF W/O item id, EDP row id, Delivery part,
  partId for store). The `store:{id}` keys from LiveWatcher stay null; StockTable already does its own diff.
- Cap: more than 200 ids per event means null (full reload is cheaper than a long IN list).
- Permissions: ids are opaque keys only. Rows are fetched through the existing permission-checked GET, so a key never
  leaks data. No per-user event filter needed (shortcut: keys are visible to any logged-in user, upgrade if a key ever
  holds sensitive text).
- Load: Publish stays O(1) in memory. `/wait` does no DB work (move the `GetStock` check to once per topic set, cached
  in LiveWatcher.StockCache).

### Frontend helper API (frontend/src/lib/live.ts + new lib/liveRows.ts)
```ts
// live.ts: the callback now receives ids (null = full). Old callbacks ignore the argument, so this is backward compatible.
export function useLive(topics: string[], cb: (ids: string[] | null) => void | Promise<unknown>, fallbackMs?: number)
//  - while busy: union the incoming ids (any null makes the result null) and rerun once (extends the busy/again logic, live.ts:98-113)
//  - 150 ms trailing debounce per subscriber, so a burst of scans becomes one fetch
//  - fireAll (reconnect / boot change / tab return) passes null, which gives the catch-up full reload

// liveRows.ts
export function mergeByKey<T>(prev: T[], next: T[], key: (r: T) => string | number,
  mode: "full" | "patch"): { rows: T[]; hit: (string | number)[] }
//  full: next is the whole list. Reuse the prev object when it is shallow-equal (memo rows skip render). Order follows next.
//  patch: replace/insert only the keys in next. Keys asked for but missing in next are deleted.
//  Returns prev itself when nothing changed, so setState bails out with no render.
export function flashKeys(keys: (string | number)[], attr = "data-key"): void   // moved from StockTable.tsx:73 (DOM class, no re-render)

export function useLiveRows<T>(o: {
  topics: string[]; key: (r: T) => string | number;
  full: () => Promise<T[]>;                       // existing load
  byIds?: (ids: string[]) => Promise<T[]>;        // optional GET ...?ids=1,2 ; missing = always full
  paused?: () => boolean;                         // editing/typing: queue the ids, apply after (as StockTable.tsx:273)
  fallbackMs?: number;
}): { rows: T[] | null; setRows; reload: () => void }
```
Rendering rules for each screen (enforced in review): stable `key={id}` (never the index), row components wrapped in
`memo`, entrance animation only on first mount (`initial={false}` after the first load), no `setData(null)` on live
reloads, never touch the focused input's row while `paused()`.

## Slices (each one shippable on its own; tsc + eslint + next build / dotnet build each time)
| # | Slice | Files | Size | Agent / model |
|---|---|---|---|---|
| 1 | Frontend only: `mergeByKey` + `flashKeys` (extracted from StockTable) + unit self-check; apply full-mode merge + sameData to EDP Planning, Delivery, Dashboard cards, Product Control, Store cards. This alone stops flicker and animation replays. | lib/liveRows.ts (new), cims/store/StockTable.tsx, edp/planning/EdpPlanning.tsx, logistics/delivery/DeliveryPage.tsx, cims/dashboard/DashboardPage.tsx, master/product/InventoryPage.tsx, cims/store/StockCards.tsx | ~150 lines | frontend / sonnet |
| 2 | Narrow topics (load win, no new code paths): Scanner listens to `scanner` + `store:{its stocks}` instead of `data`; PR to `pr`; Pick List to `picklist`; `/wait` stops calling the DB for every store topic. | ScannerPage.tsx:260, PrPage.tsx:103, PickListPage.tsx:130, LiveController.cs:20-25 | ~30 lines | backend + frontend / sonnet (check which write routes feed each screen first) |
| 3 | Backend contract: ring buffer + `IdsSince` + `LiveIds.Mark` + middleware passes ids; response adds `ids`. Old clients unaffected. | Infrastructure/LiveBus.cs, Controllers/Live/LiveController.cs | ~80 lines | backend / opus (shared concurrency core) |
| 4 | Client contract: useLive passes ids, unions while busy, 150 ms debounce, null on fireAll; `useLiveRows` hook. | lib/live.ts, lib/liveRows.ts | ~90 lines | frontend / sonnet |
| 5 | Kanban: Mark ids in write endpoints; `GET /kanban?ids=` (WHERE IN on the existing query); board uses useLiveRows patch. | Controllers/Kanban*, its service, mfg/kanban/shared.tsx + board rows | ~100 | backend + frontend / sonnet |
| 6 | WOF plan: Mark W/O item ids; `?ids=` on the plan read; patch merge that keeps pending edits (pend.current, WofPlan.tsx:71). | Controllers/Pcwof*, pc/wof/WofPlan.tsx, WoGroup.tsx | ~100 | backend + frontend / sonnet |
| 7 | EDP: Mark plan/row ids in the edp controllers; Planning + Submission patch merge; drop the PlanSubmission setIntervals that the events now cover (159,171). | Controllers/Edp*, edp/planning, edp/submission | ~120 | backend + frontend / sonnet |
| 8 | Delivery Schedule + Product Control + Max-Min: Mark keys, `?ids=`, patch merge. | DeliveryScheduleController.cs, ProductsController.cs, MaxMin controller, 3 pages | ~120 | backend + frontend / sonnet |
| 9 | Notifications + chat: bell/Min*/Edp hosts move to full-mode merge (counts only, no ids); chat replaces the 4-6 s polls with useLive(["chat","support"]) (ChatFeed already does this, ChatFeed.tsx:27). | components/notifications/*, components/chat/DirectChat.tsx, SupportChat.tsx | ~60 | frontend / sonnet |
| 10 | Remaining screens (PP, Chem, Master, Forecast): full-mode merge only. Add ids later if a screen proves heavy. | listed pages | ~80 | frontend / haiku-sonnet |

Order: 1 -> 2 -> 3 -> 4 -> 5..8 (one per release, by owner priority) -> 9 -> 10. After each slice: tester (sonnet),
reviewer (sonnet), security (sonnet) on slice 3 only. devops (haiku) does merge, .56 copy and the handbook row.

## Out of scope (not building)
- SSE or WebSocket switch, SignalR, Redis or another bus (long-poll is enough on a single IIS host).
- Pushing full row payloads inside events (keeps events tiny and permissions in one place).
- SQL Server change tracking or Service Broker (would load the DB and needs schema or permission changes).
- Realtime for the external ERP / EDP_SYSTEM (StorePC keeps the existing LiveWatcher token poll).
- Multi-server fan-out (`LiveBus` is in-process. If the API ever runs more than one instance, this needs a redesign).

## Risks
- Missed marks: a write endpoint that forgets `LiveIds.Mark` still publishes the topic with null ids, so the screen does
  a full reload. That is a safe fallback, just slower.
- A derived row changes but its key was not marked (for example a W/O total when one item changes). Mark the parent key
  too, or keep that screen in full mode.
- Filtered views: a patched row may no longer match the filter or page. The patch merge must re-apply the client filter,
  or fall back to full when the screen filters on the server (Product Control pages it: use full there plus mergeByKey).
- Ring buffer under a big import: overflow gives null and one full reload. Fine.
- Concurrency in LiveBus (slice 3): keep everything under the existing `Gate` lock. Opus plus reviewer.
- Mid-edit: patch rows arrive while the user types. Queue them until `paused()` is false (proven in StockTable.tsx:273).
- Thai text files: edit with tools, not PowerShell 5.1 Set-Content (memory note).

## Test checklist (per slice, two browsers + one tablet-size window)
- [ ] Write on A: B updates within about 1 s, only that row flashes; React Profiler shows the other rows did not render.
- [ ] B scrolled halfway or typing in a cell: no scroll jump, caret and focus kept, value not overwritten; update lands after blur.
- [ ] Burst (20 scans in 5 s): B does at most a few fetches (Network tab), with no flicker.
- [ ] Delete or insert on A: the row disappears or appears on B with no list re-mount and no entrance animation replay.
- [ ] Kill the API and restart it: B reconnects and does one full reload (boot change). Tab hidden for more than 3 s, then back: one full reload.
- [ ] User without permission for a stock/system: gets no rows (GET returns 403 or filters) even if the event names the key.
- [ ] External StorePC change: store table still updates within about 2 s (LiveWatcher path untouched).
- [ ] Old client (cached JS) against the new API: still works (ignores `ids`).
- [ ] Low-spec PC: CPU stays idle between events; no setInterval faster than 1 s added.
- [ ] Checks: `npx tsc --noEmit -p .`, `npx eslint <files>`, `npx next build`, `dotnet build`.

## Unsure / not checked
- I did not open the write controllers for Kanban, WOF, EDP or Max-Min, so their entity keys and whether `?ids=` fits
  their queries are assumptions. Check each before its slice.
- Pages listed as "no realtime found" were only grepped, not read.
- Which write routes feed Scanner, PR and Pick List (slice 2 topic narrowing) is not verified.
- The SQL cost of the full reload endpoints was not measured.
