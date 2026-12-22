# CHW-Nexus Windows package (developer notes)

Product: CHW-Nexus, CH. WATANAYONT CO., LTD. Technical names (database `CHR-Nexus-CHW`, services `chr-nexus-*`, `CHR-Nexus` folders and package name) stay.

For the technician: `installer/chw/INSTALL-GUIDE.html` (Thai, copied to the package root). Docker route: `docs/install-chw-docker.md`.

## Build

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-chw-package.ps1 -ToolsDir <path-to-tools>
```

| Switch | Effect |
|---|---|
| `-PayloadOnly` | build `dist\chw-build\payload` only |
| `-AssembleOnly` | package the existing payload with `installer\chw` and the database files |
| `-SkipNpmCi` | reuse `frontend\node_modules` |
| `-SkipApi` | keep the API already in the payload, rebuild the rest |
| `-ToolsDir <path>` | pinned tools folder, default `<repo>\tools` |

Build PC needs .NET SDK 10, Node + npm, git, and in the tools folder (not in git): `caddy\bin\caddy.exe` + `LICENSE`, `node\dl\node.zip`, `winsw\WinSW-x64.exe` + `LICENSE.txt`. The script checks SHA-256 pins for Caddy 2.11.9, Node 22.24.0 and WinSW 2.14.2.

Output: `dist\chw-package\CHR-Nexus-CHW-<sha>-<yyyyMMdd>\`, plus `.zip` and `.zip.sha256`. The sha is the commit the payload was built from; uncommitted changes are not reflected in the name.

## Contents

| Path | What |
|---|---|
| `INSTALL-ALL.cmd` `1-CHECK.cmd` `2-DATABASE.cmd` `3-INSTALL.cmd` `4-FINISH.cmd` `BACKUP.cmd` `UNINSTALL.cmd` `INSTALL-GUIDE.html` | from `installer\chw` |
| `scripts\`, `scripts\lib\` | `installer\chw\scripts` (`*.ps1`, `lib\*.ps1`, `db-order.json`) |
| `db\install\` | `database\install\*.sql` |
| `db\later\` | `database\nexus` files named in `db-order.json` |
| `payload\app\` | self-contained API (win-x64), Next.js standalone web, `node.exe`, Caddy + `Caddyfile` |
| `payload\services\` | WinSW exe and three service XML files |
| `payload\notices\`, `VERSION` | licences, commit and build date |

The build strips `appsettings.*.json`, `.pdb`, source maps and `.env*`, blanks the storage folder paths in the shipped `appsettings.json`, and fails on the leak gate. The API DLL is not obfuscated.

## Database step

`db-order.json` lists 26 later scripts; `156_Pallet_Control.sql` and `157_Pallet_Master_Scan.sql` come last, after 204. On a database this installer already set up, running `2-DATABASE.cmd` again applies only the scripts not yet in `dbo.ChwInstallLog`: for one from the 24-script package, those two.

## Tested / not tested

State on 2026-12-22, as reported by the team; the author of these notes ran nothing. Update after each real run.

Tested on the build PC: payload build; start of API, web and Caddy without Windows services; `/api/health` and the login page through port 3200; a forged `X-Forwarded-For` is overwritten. Also 245 database script tests against a stub and 177 installer tests. These results are from the 24-script package; `installer\chw\tests\sql.tests.ps1` has since changed for 156/157 and no result for it is recorded here.

Not tested: a real SQL Server (database scripts, including 156/157), the current installer on a real server, service installation, firewall rule, Windows Server, a second PC on the LAN.

## Trial to real database

Run `INSTALL-ALL.cmd` again with the real database name. Files are kept per database in `C:\ProgramData\CHR-Nexus\storage\<database name>\` and a change of database creates a new JWT key, so trial files and sessions do not reach the real system and everybody logs in again. The real database gets its own login (`chrnexus_chw_app2`). The trial database and its files remain and can be removed later by the administrator.

## Open points

- QuestPDF licence (community or commercial) not reviewed, see `installer\THIRD-PARTY-NOTICES.txt`.
- NuGet warnings: `Microsoft.Bcl.Cryptography` 10.0.2 (high), `MySqlConnector` 2.4.0 (moderate).
