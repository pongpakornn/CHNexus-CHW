# PLAN — OEE REALTIME (CHR-Nexus)

ดึง OEE สดจาก G'TEK FiSMaC (MySQL `.158` read-only) เข้ามาเก็บใน SQL Server `CHR-OEE` แล้วโชว์ dashboard ใน CHR-Nexus. Precedent = `Pallet.*` (copy จาก source read-only, API sync เติมตาราง, SystemID register ในโค้ด) — database/nexus/156_Pallet_Control.sql:1-5.

## In scope
- DB ใหม่ `CHR-OEE` (แยก database, server เดียวกัน, ทำทั้ง .56 Main + local; CHR-Nexus อ่านข้าม DB).
- Backfill 2 ปี (`TIME_START >= 2024-12-01`) + incremental poll ด้วย `INDEX_NO`.
- Poller = .NET BackgroundService ใน backend/ (source MySqlConnector read-only; dest Dapper + SqlBulkCopy).
- Dashboard house-style หน้าใหม่ + useLive + permission SystemID `Oee`.

## Out of scope (ห้ามทำ)
- ห้ามเขียนกลับ MySQL FIS (SELECT เท่านั้น). ห้าม backfill ทั้ง 1.4M แถว. ห้าม mirror ครบ 26 ตาราง — เอาเฉพาะที่ dashboard ใช้.
- ไม่สร้างตารางใน CHR-Nexus (OEE อยู่ DB แยก). ไม่ย้าย OEE เก่า (`OEECHRSQL` .2) ตอนนี้. ไม่แตะ RS485 converter stream.

## ตาราง CHR-OEE (schema `Oee`) — คงชื่อคอลัมน์ต้นทาง (ลด bug, verify ง่าย), เพิ่ม `SyncedAt` อย่างเดียว
- `Oee.StatusData` (จาก status_data) PK `INDEX_NO` — Availability + downtime pareto. index (PDT_IP,PDT_ID,TIME_START),(STOP_CODE).
- `Oee.ActualHrData` (จาก actual_hr_data) PK `INDEX_NO` — Performance (SUM T1..T13).
- `Oee.NgData` (จาก ng_data) PK `INDEX_NO` — Quality.
- `Oee.ShiftOee` (จาก shift_oee_data) PK `INDEX_NO` — AVA/PFM/QUA/OEE **precompute แล้ว** → ใช้โชว์ OEE% ตรงๆ (ทางลัดหลัก).
- `Oee.StatusLive` (จาก status_data_temp) — live board; pull เฉพาะแถว open ล่าสุด/เครื่อง, **full-replace ต่อ poll** (ไม่ sync ทั้ง 1.28M).
- Dim refresh เป็นระยะ: `Oee.Machines` (จาก sys_sci — เอาเฉพาะ Index,SCI_NO,Enable,PDT_NAME,LINE_CODE,LINE_NAME,X,Y; ทิ้ง ACT/PLAN 24 คอลัมน์), `Oee.Converters` (sys_tcp), `Oee.StopMap` (CODE,DESC_FULL,DESC_SHOT,COLOR_*) + `Oee.StopReasons`(Code,SubIndex,Desc) จาก DESC_SUB1..100 (normalize แทน 100 คอลัมน์; feed Min reasons).
- Watermark: `Oee.SyncState`(TableName PK, LastIndexNo, LastSyncAt). key เครื่อง = (PDT_IP,PDT_ID), shift 1=เช้า 2=ดึก.

## OEE formula
- หลัก: โชว์ `Oee.ShiftOee.AVA/PFM/QUA/OEE` ที่ FIS คำนวณให้แล้ว (slice แรกใช้อันนี้).
- own-calc (slice หลัง, ยืดหยุ่น filter): Availability = RUN_TIME/(TOTAL−planned) จาก StatusData (STOP_CODE 0=run; planned=15,17,4); Performance = ActualHr count ÷ (RunTime÷ideal CT, CT จาก ShiftOee.PLAN_CT/sys_sci); Quality = OK/(OK+NG) จาก NgData.

## Sync / connection / secrets
- MySQL user read-only `chr_oee@192.168.10.%` GRANT SELECT (นนท์ run บน .158; reversible DROP USER). FiSMaC ยังใช้ root@localhost.
- 2 connection ใน dotnet user-secrets เท่านั้น (ห้าม hardcode/print): `OeeSource` (MySQL .158) + `CHR-OEE` dest (.56 + Local). ต้องเพิ่ม NuGet `MySqlConnector` (ยังไม่มีใน backend).
- Poll ทุกไม่กี่วินาที: อ่าน LastIndexNo จาก SyncState → `SELECT ... WHERE INDEX_NO > @last ORDER BY INDEX_NO LIMIT @batch` → SqlBulkCopy → update watermark. Dim refresh ทุก N นาที. Backfill = chunk by INDEX_NO ครั้งแรก.

## API (`/api/oee`, read-only, permission `Oee`): `live` (status board), `oee?from&to&line&machine`, `downtime/pareto?from&to`, `trend?machine&from&to`, `shifts?date`.

## Dashboard (house style, useLive, responsive→cards, label UPPERCASE / ข้อความไทย): LIVE STATUS BOARD · OEE BY MACHINE/LINE · DOWNTIME PARETO · OEE TREND · SHIFT SUMMARY. Charts เสนอหลายแบบ (skill dataviz).

## DB scripts: database/oee/NN_Name.sql (+ _rollback) header ไทย, dual-DB, dry-run BEGIN TRAN/ROLLBACK, add-only. เข้า SCRIPT LIBRARY + DB-dictionary artifact.

## Slices (ชิปทีละชิ้น) — ใคร
1. **DB schema `CHR-OEE` + mirror tables + SyncState** (dual-DB script) + MySQL read-only user — backend (นนท์ run user บน .158), docs. ← slice แรก
2. **Poller BackgroundService**: dim refresh + incremental (StatusData/ActualHr/Ng/ShiftOee) + StatusLive — backend.
3. **API endpoints + SystemID register** (UserAdminService + UserSession + MeDto + PermissionModal) — backend.
4. **Dashboard**: launcher card + sidebar + 5 วิว, useLive, motion house — designer (DESIGN.md) + frontend.
5. **Charts polish + tests + docs** (DB artifact + handbook history) — tester, docs. security review creds ก่อน release.

## Risks
- Timezone: MySQL `timestamp` auto-convert ตาม session tz → อาจเลื่อนชั่วโมง; fix = set session tz = source หรืออ่านเป็น string. ควรยืนยัน slice 2.
- Thai encoding: DESC_SUB เป็นไทย charset MySQL (tis620/latin1?) → ต้องอ่านถูก charset ลง NVARCHAR.
- bit(1) Enable/Enable2 → BIT. ปริมาณ 2 ปี status_data ~400k ไหว; status_data_temp 1.28M ห้าม sync เต็ม.
- อย่าให้ poll กระทบ FIS (ไม่มี MA): SELECT only, LIMIT batch, throttle, backfill chunk นอกเวลา. MySQL 5.5 เก่า — เช็ค driver/SSL compat.
- Password → user-secrets เท่านั้น. ไม่แน่ใจ/ยังไม่เช็ค: จำนวนแถวจริง 2 ปี, charset MySQL, CT/ideal สำหรับ own-calc Performance.
