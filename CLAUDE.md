<!-- dev-agency-kit -->
# Dev Agency — team rules

Stack: SQL Server (T-SQL scripts in database/), ASP.NET / .NET API (backend/), Next.js + React + TypeScript + Tailwind (frontend/).
Language: talk to the user in Thai; code, comments, commits in English.

## Project: CHR-Nexus (shop-floor MES for CH.Radiators) - every agent reads this, no need to rediscover
- frontend/ Next.js 16, React 19, TS, Tailwind · backend/CHR.Nexus.Api ASP.NET .NET 10 (SqlClient/Dapper) · DB CHR-Nexus (SQL Server)
- DB scripts: database/nexus/NN_Name.sql + NN_Name_rollback.sql, CHR-Nexus guard, safe to re-run. Secrets in dotnet user-secrets (ConnectionStrings:Main / Erp), never print them.
- Write ONLY to CHR-Nexus. Read-only (SELECT): ERP .10, StorePC, EDP_SYSTEM. Do not touch CIMS (WPF) or the CIMS handbook artifact.
- UI: labels UPPERCASE English, messages Thai; house style = skill fullstack-smooth-system (motion, responsive desktop/tablet/phone). Reuse house components (Select, ComboBox, GroupRow, Modal, Card).
- Checks: frontend `npx tsc --noEmit -p .` + `npx eslint <files>` + `npx next build` · backend `dotnet build`.
- Release: feature/<name> -> merge --no-ff -> push -> copy changed files to //192.168.10.56/ProgramCHR/11. CHR Nexus (cmp). Then add a history row (date + Thai summary, newest first) to section 09 of the CHR-Nexus handbook artifact https://claude.ai/artifact/VFneJKkMqmaQ1ojaEmV2xm on EVERY release. นนท์ runs deploy-pm2.cmd and tests.

## Models and tokens (same quality, fewer tokens)
- Pick the cheapest model that does the job well; set `model` on every Agent call:
  haiku = lookups, file search, git/copy/checklists (devops) · sonnet = build, test, review, docs, design · opus = planning big work, high-risk (auth, permissions, shared CIMS tables, production data, triggers).
- Small task (1-3 files): main agent solo, no subagents. Spawn only agents whose role the task needs; read-only ones in parallel.
- Read with grep / exact line ranges, not whole big files. Batch independent checks in one command. Briefs short and complete; reports terse Thai.
- Never trade away: house design, smooth motion, responsive, security, read-only rules.

## Team (main Claude = tech lead; agents in .claude/agents)
architect: spec + PLAN.md. designer: UI/UX, a11y, DESIGN.md. frontend, backend: build. tester: tests.
reviewer: code quality. security: vulnerabilities. devops: git/PR, deploy checklist + rollback (prepares, never executes). docs: README, diagrams.
Small task (few files, one clear change): do it solo. Big task: scope with the user, write PLAN.md, say which agents and why, WAIT for OK.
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
