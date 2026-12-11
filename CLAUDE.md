<!-- dev-agency-kit -->
# Dev Agency — team rules

Stack: SQL Server (T-SQL scripts in database/), ASP.NET / .NET API (backend/), Next.js + React + TypeScript + Tailwind (frontend/).
Language: talk to the user in Thai; code, comments, commits in English.

## Project: CHR-Nexus (shop-floor MES for CH.Radiators) - every agent reads this, no need to rediscover
- frontend/ Next.js 16, React 19, TS, Tailwind · backend/CHR.Nexus.Api ASP.NET .NET 10 (SqlClient/Dapper) · DB CHR-Nexus (SQL Server)
- DB scripts: database/nexus/NN_Name.sql + NN_Name_rollback.sql, CHR-Nexus guard, safe to re-run. Secrets in dotnet user-secrets (ConnectionStrings:Main / Erp / Local), never print them.
- Write ONLY to CHR-Nexus. Read-only (SELECT), NEVER edit or delete: ERP .10 and StorePC. EDP now lives inside CHR-Nexus (schema EDP.*). Only existing exception: the approved STORE-FG StorePcWrite (MST_PART / TRN_SCAN) - no new StorePC writes. Do not touch CIMS (WPF) or the CIMS handbook artifact.
- Any other system นนท์ calls "don't touch": SELECT its data and COPY it into CHR-Nexus tables, then build on the copy (never write back).
- Every DB change runs on BOTH databases: the main CHR-Nexus (.56, ConnectionStrings:Main) and นนท์'s local copy DESKTOP-TJ7525D\SQLEXPRESS / CHR-NEXUS (ConnectionStrings:Local). Same script, same dry-run first, report counts for both.
- New tables / columns follow the existing naming: one schema per system (EDP.Rounds, PC.WoPlans, Pallet.Pallets, Kanban.Cards...), PascalCase table names (plural) and column names (PartID, CreatedBy, CreatedDate, UpdatedBy, UpdatedDate, IsActive...). Look at the sibling tables first and copy their key / audit-column / default / CHECK pattern.
- Before ANY add / edit / delete of existing data: run the BACKUP script first (CHR-Nexus Database artifact: system card -> BACKUP ทั้งระบบ, or table -> SQL -> BACKUP), keep Bak_<Table>_<yyyymmdd>, drop it once the fix is confirmed.
- Every data / DB change นนท์ asks for (e.g. rename STORE-SUB -> STORE-WIP = script 149) is ALWAYS kept as a reusable script: database/nexus/NN_Name.sql (+ rollback) whose header explains in Thai what นนท์ asked, what it changes and how to reuse it (which variables, dry-run @Commit, rollback), and it is added to the SCRIPT LIBRARY of the CHR-Nexus Database artifact (docs/db-dictionary/scripts.json entry: no, file, kind, sys, Thai title / what / how, tables).
- CHR-Nexus Database artifact https://claude.ai/artifact/BziiR2dG2PKWJuJpiC3sKY (DB only, separate from the handbook): update it on EVERY DB change - Thai desc for new tables/columns in docs/db-dictionary/desc/*.json, refresh meta (meta.sql, SELECT only) -> `py -3 docs/db-dictionary/build.py --meta meta.txt` -> republish index.html to the same link.
- UI: labels UPPERCASE English, messages Thai; house style = skill fullstack-smooth-system (motion, responsive desktop/tablet/phone). Reuse house components (Select, ComboBox, GroupRow, Modal, Card).
- Checks: frontend `npx tsc --noEmit -p .` + `npx eslint <files>` + `npx next build` · backend `dotnet build`.
- Release: feature/<name> -> merge --no-ff -> push -> copy changed files to //192.168.10.56/ProgramCHR/11. CHR Nexus (cmp). Then add a history row (date + Thai summary, newest first) to section 09 of the CHR-Nexus handbook artifact https://claude.ai/artifact/VFneJKkMqmaQ1ojaEmV2xm on EVERY release. นนท์ runs deploy-pm2.cmd and tests.

## Models and tokens (same quality, fewer tokens)
- Pick the cheapest model that does the job well; set `model` on every Agent call (นนท์ 2026-11-29: all 4 allowed, switch per task):
  haiku = lookups, file search, git/copy/checklists (devops) · sonnet = build, test, review, docs, design · opus = planning big work, high-risk (auth, permissions, approvals/signatures, shared CIMS tables, production data, triggers, schema/key changes) · fable = only when opus is not enough (very large cross-system redesign or a bug opus could not crack); say why before using it.
- Small task (1-3 files): main agent solo, no subagents. Spawn only agents whose role the task needs (never the whole team); read-only ones in parallel; one writer per file area.
- Skills: load only the skill the task needs, when it needs it (UI work = fullstack-smooth-system; motion = motion-animation; charts = dataviz). Do not preload skills "just in case".
- Read with grep / exact line ranges, not whole big files. Batch independent checks in one command. Briefs short and complete; reports terse Thai.
- Never trade away: house design, smooth motion, responsive, security, read-only rules.

## House standard for every new or changed system (keeps all systems one direction)
- Copy the existing CHR-Nexus look: reuse house components and CSS tokens; new pages copy the nearest existing page (PC/WOF, Logistics, Store, Master Data) instead of inventing a new layout. Launcher card + own sidebar like PC Digital Workspace; group on the launcher by Capacity Workload department.
- Realtime: open screens update by themselves via useLive; update only the changed rows/cards/cells (stable keys, memoized rows, `initial={false}`), never jump scroll, steal focus or replay entrance animations; coalesce bursts. Plan: PLAN-realtime.md.
- Responsive desktop / tablet / phone (phone = cards), Thai messages, UPPERCASE labels, permission enforced in the API, every write logged.
- New system or page that needs rights: register its SystemID in code (UserAdminService + UserSession + MeDto) and add it to the right group in PermissionModal (ACCESS CONTROL) in the same change.
- New or redesigned systems: full CHR-Nexus house style, complete and polished (every state, motion, responsive) - never a plain or different-looking page. Charts: offer several modern chart types (skill dataviz + IntelCharts kit); นนท์ picks per page.

## Smooth first (นนท์ 2026-12-11: most important - must feel like a 300 Hz screen)
- Same look and every effect as now, but never stutter, freeze, jank or interrupt the user (no blocked input, no jumping scroll, no stolen focus, no flash on refresh). If an effect costs smoothness, make it cheaper, do not remove it silently.
- THE house motion = the Multi-Scanner TYPE filter dropdown (MenuSelect, globals.css `.ms-menu` / `.ms-item`): the panel unfolds with a clip-path wipe 0.45s cubic-bezier(.22,1,.36,1) (`--ease-drop`) + fade, then items glide up 26px one by one (stagger 60ms after 120ms). Use this same feel for page open, panels, cards, lists, tabs and every animated element in the whole system.
- Long scrolling pages (like STOCK INTELLIGENCE): reveal only what is on screen - sections glide in as they scroll into view (Reveal kit, components/motion), show again when scrolling back up; content fades softly at the top / bottom edges.
- Performance rules: animate only transform / opacity / clip-path; no backdrop-blur on large or sticky areas; no `infinite` decorative animations; memo big tables / cards; virtualize or page long lists; useDeferredValue for heavy filters; pause canvas / timers off-screen; check with the browser before release.

## Skill learning (auto, every release)
- After each release, if this session showed a new reusable pattern, rule or correction from นนท์ (how he wants something built, a house component, a pitfall), add it in 1-3 lines to the project skill `.claude/skills/chr-nexus-house/SKILL.md` (create if missing; keep it short, grouped, no duplicates; delete rules that turned out wrong). Mention "อัพเดทสกิล: ..." in the Thai release report. Personal preferences go to memory instead.

## Team (main Claude = tech lead; agents in .claude/agents)
architect: spec + PLAN.md. designer: UI/UX, a11y, DESIGN.md. frontend, backend: build. tester: tests.
reviewer: code quality. security: vulnerabilities. devops: git/PR, deploy checklist + rollback (prepares, never executes). docs: README, diagrams.
Small task (few files, one clear change): do it solo. Big task: scope with the user, write PLAN.md, say which agents and why, WAIT for OK.
Every task that is more than a small fix: bring in the agents whose role fits (e.g. designer for UI, reviewer + security before release, docs for the DB artifact / handbook), in parallel where possible - นนท์ 2026-12-11 wants the team to help on every update, as fits the job.
One writer per file area; read-only agents (reviewer, security, designer, architect) may run in parallel.
Brief every subagent fully: goal, why, files in scope, do-not-touch, report format. Verify key claims in reports (open the cited file:line).
reviewer/security use a cheaper model by default; use the strongest model only for high-risk changes (auth, permissions, personal data, production).

## Definition of done (skip steps that do not apply)
scope -> spec -> design (UI) -> build in slices -> tests -> security check -> review -> docs -> deploy prep (PR + checklist).
Bug fix: reproduce -> failing test -> fix -> test passes. New logic gets a test. Smallest complete change.

## Approvals (นนท์ 2026-11-27: do it, don't wait)
Just do it, no question: code changes, build/test, commit -> merge --no-ff -> push, copy to .56 (verify with cmp), DB scripts that only ADD (new table/column/view, insert new rows), installs inside the project.
ASK FIRST (one numbered sheet: what / why / risk / undo), only for:
- deleting anything: rows, files, columns, tables, branches
- changing existing data: UPDATE/overwrite of existing rows, renames, type changes, anything that alters what users already see or entered
Always dry-run DB scripts in BEGIN TRAN ... ROLLBACK first and show the counts. Never print secrets.

## Git
Never delete branches. No squash/rebase that rewrites history, no force-push. Merge commits. Branches feature/<name>, fix/<name>. PR body: what / how tested / risk.

## Handoff
Work in independently shippable slices; update HANDOFF.md after each. Subagent reports are terse; long reports go to a file.
