# PLAN: OEE live feed from FiSMaC port 7008 (read-only)

Goal: the OEE screens show the CURRENT state the way the FiSMaC screen does (current stop + reason + since,
job start, job ACTUAL / TARGET, today's plan, stop count) - not only what FiSMaC writes to MySQL when a state ends.

## What we know (capture 2026-12-14 01:14, one test request 01:16 = 75 ms, normal reply)
- FiSMaC.exe (VB6 + Winsock) on 192.168.10.158 listens on TCP 7008 for "Client Monitor" PCs (.159 today).
- Client cycle (~1.5 s): connect -> `000001` hello (client name / version) -> server `000002` ack
  -> client `000200` (realtime request) -> server `000201` snapshot of ALL machines, ends with 0x03 0x04 -> close.
- Frame: `\x01` + 6-digit command + `\x11000000\x12000000\x13000000\x14\x02` + fields split by `\x1e` (0x1E), text cp874.
- Snapshot: field0 = machine count, field1 = server time `HHmmssMMddyyyy`, then 144 fields per machine:
  0 SCI_NO · 1 name · 2 enable · 4 last update · 5 current state since · 6 ? · 7 stop code (0 = run) · 8 sub code
  · 9 main stop name · 10 sub stop detail · 11 colour · 12 job order · 13 job start · 17 operator · 18 part no
  · 19 part name · 21 job ACTUAL · 29 plan CT x100 · 30 today's plan · 31 TARGET · 33 cavity · 34 shift actual
  · 43 stop count · 75.. hourly (time, plan, actual) x 24. Unconfirmed offsets get checked against the FiSMaC screen.

## Build (slices)
1. `OeeLiveFeed` hosted service in the API: every 2 s one cycle exactly like .159 (same bytes, nothing else sent),
   5 s timeout, parse, keep the latest snapshot in memory (+ age). Hello bytes live in user-secrets (Oee:FeedHello),
   never in code. Off by config switch; on any error back off to 30 s and the screens fall back to MySQL as today.
   Production process only (like SYNC alerts) so dev PCs never add a second poller.
2. Live merge: LiveItem uses the feed (when < 10 s old) for state / reason / since / job / actual / target / start;
   MySQL stays the history + fallback. Parser unit tests from the captured snapshot (anonymised fixture).
3. Screens: MACHINE RESULT hero = current stop + Main / Sub stop + time; WORK ORDER = FiSMaC actual / diff /
   remain time; SHIFT OUTPUT = today's plan / realtime plan; GROUP MONITOR cards + DASHBOARD live states.
4. Health: LagBadge shows "FiSMaC LIVE" vs "MySQL"; alert if the feed is down > 2 min.

## Safety
- Read-only: only the two client commands .159 already sends; never `cmdControl` / setup commands.
- One poller (2 s) = same load as one more Client Monitor PC. Stop at once if .159 or FiSMaC shows any problem.
- No DB writes to FiSMaC MySQL; nothing written to CHR-Nexus main DB (OEE stays in CHR-OEE / memory).
