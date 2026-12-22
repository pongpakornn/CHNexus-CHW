# CHR-Nexus clean database install

Creates an EMPTY CHR-Nexus database from scratch: full schema, one admin user, no company data.
Default name for CHW: `CHR-Nexus-CHW` (any name starting with `CHR-Nexus` is accepted).

## Order

```
sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 00_create_db.sql
sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 10_schema.sql
sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -v AdminUser="admin" -i 30_seed.sql   # AdminPassword from env
sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 99_verify.sql
   ... start the API once, wait about 10 seconds (it hashes the admin password) ...
sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 40_after_first_start.sql
```

**Use `install.ps1`** rather than raw sqlcmd: it validates DbName, AdminUser and the password before sqlcmd starts (a single quote in a value would break the SQL batch before the SQL-side checks run). `install.ps1 -Server <server> -DbName CHR-Nexus-CHW -AdminUser admin` runs 00, 10, 30, 99 and stops at the first failure.
The password is prompted (SecureString) or read from `$env:ADMIN_PASSWORD`; it reaches sqlcmd as the environment variable `AdminPassword`
(sqlcmd resolves `$(AdminPassword)` from it), so it is not on the command line. Auth: Windows login, or set `SQLCMDUSER` and `SQLCMDPASSWORD`.
Add `-TrustServerCertificate` for a self-signed server certificate.

Always pass `-b` (exit non-zero on error) and `-f 65001` (UTF-8; the schema holds Thai text in error messages).

| Param | Used by | Rule |
|---|---|---|
| `DbName` | all | starts with `CHR-Nexus`, only letters, digits, `_`, `-`, max 100 |
| `AdminUser` | 30 | 1-20 chars: letters, digits, `.`, `_`, `-` |
| `AdminPassword` | 30 | 8-128 printable ASCII chars, no single quote; environment variable only (never `-v`, it shows in the process list) |

Scripts 10, 30, 40 and 99 refuse to run unless the current database name starts with `CHR-Nexus`.

There is no `20_external_stubs.sql`: the one stub is folded into `10_schema.sql`.

## What each script does

- `00_create_db.sql` creates the DB, compatibility level 150 (SQL Server 2019 level; nothing newer is used). No file paths (server default folders), server default collation. Refuses a bad name or an existing DB (RAISERROR, exit 1).
- `10_schema.sql` schemas, tables, constraints, indexes, views, procedures, function, triggers, synonyms. No data, no users/logins/permissions, no file paths.
- `30_seed.sql` the admin user only. Refuses empty or invalid inputs, and refuses if `Nexus.Users` already has rows.
- `40_after_first_start.sql` fails if any user has `PasswordHash` NULL; otherwise sets `Password = NULL` where a hash exists. Login with `Password` NULL and a hash present verifies the hash (`backend/CHR.Nexus.Api/Services/Users/PasswordStore.cs:54`); the API runs `PasswordStore.Backfill` at start. A later password change writes the hash only (`PasswordStore.cs:93`, `:117`).
- `99_verify.sql` (run right after install; its Permissions check fails once stocks exist) asserts the numbers below, empty tables, no cross-database references, no `Pallet`, `192.168`, `\\`, `Stock-CHR`, `PRESS1`, `ED PAINT` text. On a count mismatch it prints expected and found.

## Objects in the result (checked by 99_verify)

Tables 138, views 10, procedures 9, scalar function 1, triggers 6, synonyms 73, foreign keys 75, primary keys 138, unique 28, check 83, default 354.
Schemas: Bom, ChemControl, CIMS, Core, EDP, Kanban, LG, Master, Mifc, Nexus, PC, ProductionPlan (+ dbo).
Synonyms are all inside the database (schemas `CIMS` and `Core` alias `Nexus` objects); none points at another database.

## What was dropped, and why

Source: a schema-only extract of the reference database (no data), then cleaned by a generator script. 230 tables in, 138 out.

1. Pallet tracking (not in these base install scripts; it comes with `database/nexus/156_Pallet_Control.sql` and `157_Pallet_Master_Scan.sql`): schema `Pallet`, tables `Pallet.Pallets`, `Pallet.PalletMoves`, their indexes, defaults, check and foreign keys.
2. Backup and scratch copies of tables (not used by any backend code; they would carry copies of reference data). 90 tables:
   - schema `SyncBak` (13 tables), `dbo.MST_PERM_BAK_*`, and 76 tables named `*_Bak<n>`, `Bak_*` or `*_Deleted<n>` in the EDP, Kanban, Master, Nexus and ProductionPlan schemas (full names are not listed here; compare with the table list of a source database)
   - the indexes, defaults, check and foreign-key batches that belonged to those tables
3. One extended property (`Nexus.Stocks.CIMS_CoilStart`, a developer note).
4. Cross-database objects: the extract held no synonym or object with a 3-/4-part name. The only external read was `Nexus.vw_StorePcLive` (read a table of a separate legacy store program), stubbed below. `CIMS` and `Core` remain as in-database schemas holding synonyms.
5. Tool noise: sqlpackage header, `:setvar` lines (DatabaseName, DefaultFilePrefix, DefaultDataPath `/var/opt/mssql/data/`, DefaultLogPath), `USE`, SQLCMD-mode check, all `PRINT` lines. The trailing "re-check constraints" statements are kept for kept tables only. The extract had no logins, users, role members, file paths, filegroups other than PRIMARY, or refactorlog.

## Stubs and edits to kept objects

| Object | Change | Why |
|---|---|---|
| `Nexus.vw_StorePcLive` | stub: the same 19 columns and types, `WHERE 1 = 0` | it read a table of a legacy program that does not exist here. `Nexus.vw_StockMonitoring` still joins it, so it must exist and return nothing |
| `Nexus.Users.Password` | made NULLable (source: NOT NULL) | `40_after_first_start.sql` must be able to clear it; the API already handles NULL |
| `Nexus.trg_ScanTransactions_AutoPR` | fallback department and target-person literals replaced by empty text | they were organisation-specific; empty until the PR page has history (`Nexus.PRLookups`) |
| `Nexus.sp_Stock_Transfer`, `Nexus.sp_Stock_Delete`, the AutoPR trigger | organisation-specific stock name removed from two messages and a comment; the fallback stock code became `MAIN` | the procs find the main stock by `IsMain`, not by name |
| `ChemControl.Parameters.Line` default | `N'ED PAINT LINE'` became `N''` | organisation-specific. The only insert (`Services/ChemControl/ChemControlService.cs:144`) always supplies `Line`, so nothing relies on the default |
| `ProductionPlan.Machines.Dept` default | `N'PRESS1'` became `N''` | same reason; the only insert (`Services/ProductionPlan/ProductionPlanService.cs:164`) always supplies `Dept` |
| `CK_Stocks_StockGroup` (`StockGroup = 'COATING'`) | kept | the backend itself accepts only `COATING` or none (`Controllers/Store/StoreController.cs:136`, SUBCONTRACT STORE feature), so the constraint matches the code |

## Seed (30_seed.sql): why each row

- `Nexus.Users`: one row. `UserLevel = 1`, `IsMasterAdmin = 1`, `IsLocked = 0`, `IsOnline = 0`, `FullName = 'Administrator'`, `Password` = given plain text, `PasswordHash` NULL. `UserSession.P()` (`Models/Users/UserSession.cs:34-39`) lets Level 1 do everything without Permissions rows; login reads only this table (`AuthService.cs:126-145`).
- `Nexus.Permissions`: one row `StoreMaxMin / VIEW`, written by the existing trigger `trg_Users_GrantStockView`, not by the seed.
- Nothing else. An empty `Nexus.Stocks` gives an empty stock list: `StoreController.Stocks` (`Controllers/Store/StoreController.cs:60-81`) just maps the rows.

## Needs owner decision (not seeded, nothing invented)

- Kanban types: `Kanban.KanbanTypes` is empty; a Kanban order cannot be created until PRODUCTION / WITHDRAWAL / SETUP rows exist (`KanbanService.cs:188`). Generic source: `database/nexus/117_Kanban_Types.sql`, `135_Kanban_Type_Setup.sql`.
- Defaults the app falls back to in code, so not needed to start: `ProductionPlan.Settings` and `ShiftHours` (saving settings updates rows that do not exist, so a save would silently do nothing: source `33_Production_Plan.sql`), `Kanban.Formulas` default formula, `Nexus.PartFieldTypes` / `PartFieldUnits` (15), `Nexus.MinReportSettings` (19), `EDP.AlertSettings` (29), `Nexus.LayoutSettings` (20).
- `Nexus.MaxMinFormulas` is different: it has no code fallback for the calculation (`Nexus.sp_MaxMin_Calculate` joins the table), so with no default row the Max-Min calculation updates nothing. Add it as in `docs/install-chw-docker.md` step 4.
- Modules: EDP, Kanban, PC (Work Order Follow), Bom, LG, Mifc, ChemControl, ProductionPlan, Master tables belong to optional modules. They are installed (empty). Say if fewer are wanted.
- Collation: server default. The reference database collation was not checked.
- The backend `appsettings.json` shipped in the repo still holds file-share paths and addresses from the reference site; set your own before starting the API.

## Schema changes after 2026-12-10

The generator for `10_schema.sql` is kept by the development team. Schema changes after 2026-12-10 come from the later scripts: `database/nexus/README-CHW-158-205.md`.

## Tested

SQL Server 2022 RTM-CU28 (16.0.4335) in Docker, sqlcmd 15, compatibility level 150. Not tested: SQL Server 2019 / 2017 / 2025, Express, Windows hosts. The API (login, hash backfill, empty stock list, 40, login again) was tested against this schema on 2022.
