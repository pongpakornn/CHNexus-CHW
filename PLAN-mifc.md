# PLAN — PC Digital Workspace › MIFC (Material & Information Flow Chart)

Port of นนท์'s demo github pongpakornn/CHR-MIFC (MIT, read-only copy:
C:\Users\pongp\AppData\Local\Temp\claude\b742753aeb71d4f5\03e40428-9631-4d0e-874c-752c75c13283\scratchpad\mifc-src)
into CHR-Nexus, house style. นนท์ 2026-12-01:
- new system card **MIFC** on the PC Digital Workspace page (/pc), icon = frontend/public/images/systems/mifc.webp
- no "enter your name" dialog (CHR-Nexus login = the user)
- 3 pages in this order: **MIFC SYSTEMS** · **เครื่องมือ (TOOLS)** · **คู่มือ (GUIDE)**
- TOOLS = Symbol Library + Flow Line Types on one page, with ADD / EDIT / DELETE and change image
- GUIDE split into groups

## Routes (frontend/src/app/(app)/pc/mifc/)
- `/pc/mifc` MIFC SYSTEMS = chart table (repo ChartsPage: search, type / status filter, paging, phone cards, add / edit / delete)
- `/pc/mifc/[id]` canvas builder (repo FlowBuilder + Palette + Inspector + SequencePanel + LeadTimePanel + MifcNode/MifcEdge, Test Run → Save → LIVE FLOW, Export PDF/PNG)
- `/pc/mifc/tools` TOOLS
- `/pc/mifc/guide` GUIDE
- Sidebar when inside /pc/mifc: MIFC SYSTEMS · เครื่องมือ · คู่มือ (like WOF_ITEMS in lib/menu.ts)

## Ownership (one writer per file area)
- backend agent: database/nexus/106_Mifc.sql (+ rollback), backend Mifc controllers/services/models, rights registration (backend side), image storage.
- frontend A (canvas): pc/mifc/page.tsx, pc/mifc/[id]/, pc/mifc/components/ (charts + flow), pc/mifc/lib/ EXCEPT symbols.tsx / edges.ts / tools.ts.
- frontend B (tools, guide, launcher): pc/mifc/tools/, pc/mifc/guide/, pc/mifc/lib/symbols.tsx, lib/edges.ts, lib/tools.ts, pc/page.tsx card, lib/menu.ts, PermissionModal.
- main: deps (@xyflow/react 12.12.1, lucide-react 1.84.0 installed), run script, review, build, release.

## Rights
SystemID `PC_MIFC` "PC › MIFC": VIEW = open / view charts + tools + guide · ADD = new chart · EDIT = edit / save chart, manage tools · DELETE = delete chart / tool.
MeDto flags: `pcMifc` (view), `pcMifcAdd`, `pcMifcEdit`, `pcMifcDelete`. PermissionModal group PC ids += "PC_MIFC".

## Data (CHR-Nexus only, schema Mifc, add-only)
- Mifc.Charts — same columns as repo dbo.MifcCharts (Id, Code unique, Name, LineName, PartNo, PartName, ChartType Initial/Before/After/Future, Status Draft/Active, Description, FlowJson, NodeCount, EdgeCount, Version, CreatedBy, CreatedAt, UpdatedBy, UpdatedAt, soft delete as repo does).
- Mifc.ChartHistories — as repo.
- Mifc.Tools — Id, Kind ('SYMBOL'|'LINE'), ToolKey NVARCHAR(80) unique (built-in key = override of a built-in, else custom key), Name, Category, ImageFile NULL, Props NVARCHAR(MAX) JSON NULL, IsBuiltIn BIT, IsActive BIT (built-in "deleted" = hidden), SortNo, CreatedBy/At, UpdatedBy/At.
  Images: Storage folder "MIFC Tools" (like part images), png / jpg / webp only (signature check, ≤ 2 MB, no SVG).

## API
Charts — keep the repo's request/response shapes (repo docs/API.md, ChartsController, Dtos/ChartDtos.cs) under `api/mifc/charts`
(list with paging/filter, get, create, update with version → 409 + Thai message on conflict, save flow, history, delete).
Realtime = LiveBus.Publish("mifc") (no SignalR / presence); frontend uses useLive(["mifc"]).

Tools:
- GET    `api/mifc/tools` → [{ id, kind, key, name, category, imageUrl, props, isBuiltIn, isActive, sortNo, updatedBy, updatedAt }] (overrides + custom, incl. hidden)
- POST   `api/mifc/tools` { kind, key?, name, category, props? } → created row (key = a built-in key → override row; empty → server makes "custom-<n>")
- PUT    `api/mifc/tools/{id}` { name, category, props, isActive, sortNo }
- DELETE `api/mifc/tools/{id}` (custom → row + image removed; override → row removed = back to built-in default)
- POST   `api/mifc/tools/{id}/image` multipart "file" → row · DELETE `api/mifc/tools/{id}/image`
- GET    `api/mifc/tools/{id}/image` (VIEW right; served as image, nosniff)
Every write: Activity Log + LiveBus "mifc". Thai messages. Validation server-side.

## Frontend contract between A and B (lib/tools.ts, owned by B)
```ts
export function useMifcTools(): { symbols: SymbolDef[]; edgeKinds: EdgeKindDef[]; loading: boolean; reload: () => void };
```
built-in SYMBOLS / EDGE_KINDS (ported from repo lib/symbols.tsx, lib/edges.ts) merged with api rows:
override changes name / category / image / props, isActive=false hides it, custom rows are added.
SymbolDef gains optional `imageUrl?: string`; SymbolArt / SymbolPreview render the image when set.
A's Palette / Inspector / edges use `useMifcTools()` instead of the static lists (fallback to static when the API fails).
