# PLAN — MODEL LINE INTERACTIVE (preview)

Status: PREVIEW in progress (2026-12-15). No DB, no backend, no release until นนท์ OKs.

## What
A realistic 3D digital twin of the CHR plant line inside CHR-Nexus: launcher card "MODEL LINE INTERACTIVE" with an ON PLAN badge -> `/model-line` full-page 3D view.
Click a bay -> camera flies in; click a machine -> info panel + its moving part animates (press ram, robot swing, CNC head, signal tower).

## Inputs (friend's folder `อื่นๆ/12. CHR-Nexus Tool/3. Model Line`)
- `20260710 UPDATE ALL Model.pdf`: one A1 plant drawing, vector only (no text layer). Read by eye: TOOL ROOM + FACTORY 1..10 + AMMONIA + STORE FG + utility yard, each with its department label.
- 297 `.glb` machines (Blender export, Draco, metres, Y up, flat colours, no textures, no animations), 4.06 M triangles total, 30 MB.
  Node names give moving parts: `*Slide*/*Ram*` (press ram), `*Arm*/*Wrist*/*Effector*/*Forearm*` (robot), `*Spindle*/*Head*/*Carriage*/*Saddle*` (CNC), `*Beacon*/*Stack*/*Lamp*/*SignalTower*` (lights).

## Layout (from นนท์'s "20260129 UPDATE LAY OUT ZONE NEW" PDF)
`frontend/scripts/model-line-layout.tsv` = machine code + model + position read from the drawing labels (PDF points, page rotated 270°).
`frontend/scripts/model-line-catalog.mjs` -> `src/app/(app)/model-line/catalog.ts` (sorted by machine code) + copies GLBs to `public/model-line/`.
GLB per position: same code in the file name (129) -> model name (149) -> same machine type (4). 77 GLBs not on the drawing -> STAGING row south of the plant.
Scale 0.5 m/pt fitted by eye (shortcut): re-fit when a surveyed distance is known. Some small labels were unreadable (ZONE A press codes, spot-weld cells) -> stand-in ids (ZA-PM-1.., SW-340-a..).

## Smoothness design (top priority)
- Raw three.js engine like `cims/layout-3d/engine.ts` (house precedent): render on demand only (camera move, animation running, hover), stop when tab hidden / canvas off-screen.
- Far = one InstancedMesh of category-coloured proxy blocks (1 draw call for all 297). Near the camera = real GLB, loaded lazily (Draco worker), merged per machine into 1 static mesh (vertex colours) + 1 moving-part mesh + 1 light mesh. Distance + budget LOD (phone budget smaller).
- Animate transform / emissive uniform only; DPR capped; no shadows map on phone; no post-processing.
- React UI (HUD, info panel, bay chips) outside the canvas; selection state does not re-render the canvas.

## Team
- lead (main): scope, catalog, PLAN, verify, report.
- designer (sonnet): HUD / info panel / bay chip / launcher card art direction, phone layout -> `DESIGN-model-line.md`.
- frontend (opus): engine + page + launcher card (one writer for `model-line/`, `lib/menu.ts`).
- reviewer (sonnet): perf + code review before report.

## Done
Card shows ON PLAN · page renders the full line with the friend's machines · tsc + eslint + next build pass · browser check desktop / tablet / phone · Thai report.
