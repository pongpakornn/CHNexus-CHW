---
name: legacy-system-data-recovery
description: ดึงข้อมูลจากระบบ vendor เก่า/หมด MA (ที่แก้ไม่ได้ ห้ามพัง) ออกมา mirror เข้า DB ของเราแบบ read-only + realtime โดยไม่กระทบระบบเดิม — หา data, กู้ connection จาก memory dump, mirror schema+ข้อมูล, ทำ poller. ใช้เมื่อเจอระบบปิดที่ไม่มีเอกสาร/รหัส แต่ต้องเอาข้อมูลมาต่อยอด (เช่น OEE/FIS, เครื่องจักร, ตู้ควบคุม).
---

# Legacy / abandoned-vendor system → read-only realtime mirror

วิธีเอาข้อมูลจากระบบที่เรา**ไม่ได้เขียนเอง / vendor หายไป / ไม่มีคู่มือ-รหัส** ออกมาใช้ โดย
**อ่านอย่างเดียว ไม่แตะของเดิม** แล้ว copy เข้าฐานของเราเพื่อต่อยอด (dashboard, รายงาน, ERP).

> **SCOPE / ใช้ได้เมื่อไหร่ (สำคัญ):** เฉพาะระบบที่ **บริษัทเราเป็นเจ้าของ / เรามีสิทธิ์ดูแล** และเราได้รับมอบหมายให้ดูแล เท่านั้น.
> ทุกขั้นตอนบนต้นทางเป็น **SELECT อย่างเดียว** ห้าม INSERT/UPDATE/DELETE/เปลี่ยน config บนระบบเดิม (มันมักไม่มี MA = พังแล้วไม่มีคนซ่อม).
> รหัสที่กู้มาได้ = **ความลับ** เก็บใน secret vault (dotnet user-secrets / env) เท่านั้น **ห้าม** hardcode / commit / พิมพ์ลงไฟล์นี้.
> Copy-don't-write-back: ต่อยอดบน "สำเนา" ในฐานเรา ไม่เขียนกลับต้นทาง.
>
> **ไม่ใช่สำหรับ (ห้ามเด็ดขาด):** เจาะ/เข้าระบบของคนอื่นหรือของ vendor ที่บริษัทไม่ได้เป็นเจ้าของ, brute-force / เดารหัส, เขียน exploit โจมตี, ปิด-ลบ-แก้ log เพื่อกลบร่องรอย (anti-forensics), หลบการตรวจจับ. งานนี้คือ **กู้ข้อมูลของบริษัทเราเองที่เข้าไม่ได้เพราะ vendor หาย/ลืมรหัส** ไม่ใช่การโจมตี. ถ้าไม่แน่ใจว่าเป็นระบบที่เรามีสิทธิ์ → หยุดแล้วถามเจ้าของก่อน.

## ภาพรวม pipeline
```
[ระบบ vendor]  --(1) หา data อยู่ไหน-->  [DB engine จริง]
      |                                        |
 (2) กู้ connection (memory dump)              | SELECT only
      |                                        v
 (3) ยืนยันต่อ remote ได้  -->  (4) mirror schema+ข้อมูล 2 ปี  -->  [DB ของเรา]
                                      (5) poller realtime (incremental)  <--┘  อัปเดตเอง
```

---

## Phase 1 — หา "ข้อมูลจริง" อยู่ที่ไหน
อย่าเชื่อค่า default ในโปรแกรม ดูของจริง:
- โปรเซส/พอร์ตอะไรเปิด: `netstat -ano`, `Get-Process`, `Get-Service` → เดา DB engine (3306=MySQL, 1433=SQL Server, 5432=Postgres).
- โปรแกรมต่อ DB ยังไง: ดู driver (ODBC), service, `my.ini`/`*.config`/`*.ini` ข้างโปรแกรม.
- **datadir จริง** อ่านจาก `my.ini` (`datadir=...`) — มักอยู่ `C:\ProgramData\...` ไม่ใช่ `Program Files\...\data`.
- InnoDB vs MyISAM: ถ้า **InnoDB** (data รวมใน `ibdata1`) → อ่านไฟล์ `.MYD` ตรงๆ ไม่ได้ **ต้องต่อผ่าน DB server (ต้อง login)**. MyISAM ถึงจะอ่าน `.MYD` ได้.
- ดูว่า data ไหลจริง: `ibdata1`/ไฟล์ data ถูกเขียนล่าสุดเมื่อไหร่ (modified time) = ระบบยัง active.
- **map สาย data-flow ทั้งเส้น** ไม่ใช่แค่ DB: ของจริงมักเป็น `อุปกรณ์หน้างาน → ตัวแปลง/คอนเวอร์เตอร์ → โปรแกรม vendor → DB`. รู้ทั้งเส้นช่วยเลือกจุด tap ที่ปลอดภัยสุด (เกือบทุกครั้ง = DB ปลายทาง). เช่น OEE: `กล่องนับ (Interfacecom) → RS485 → ตัวแปลง LAN (Hi-Link :1470) → FiSMaC → MySQL`. คอลัมน์อย่าง `PDT_IP` ในตารางอาจเป็น **ลำดับตัวแปลง** ไม่ใช่เลขอุปกรณ์จริง — ยืนยันความหมายก่อนตีความ.
- เครื่องมือตั้งค่าอุปกรณ์ของ vendor (เช่น "I-Service TCP") ต่อตัวแปลงตัวเดียวกับโปรแกรมหลัก และมักรับได้ **ทีละ connection** → เปิดตอนไลน์ทำงานจะไปแย่ง/ทำข้อมูลหาย. ดูอย่างเดียว อย่ากด Change/Reset/Update Firmware ระหว่างผลิต.

## Phase 2 — กู้ connection/รหัส เมื่อ config ถูกล็อก/หาย
**ลองที่เบา-เสี่ยงน้อยก่อน memory dump** (ทั้งหมดอ่านอย่างเดียว บนเครื่องที่เราดูแล):
- ไฟล์ config ข้างโปรแกรม: `*.ini` / `*.config` / `appsettings*.json` / `*.udl` / `web.config` (`<connectionStrings>`).
- **ODBC DSN** ใน registry: `HKLM\SOFTWARE\ODBC\ODBC.INI\<dsn>` (+ `WOW6432Node` สำหรับ 32-bit) → ได้ Server/Database/User (รหัสมักไม่อยู่ที่นี่).
- ค่าที่โปรแกรมเก่าซ่อนใน registry: `HKCU\Software\<vendor>`, `HKEY_USERS\...\Software\VB and VBA Program Settings` (โปรแกรม VB6 เก่า).
- `.udl` เปิดด้วย Notepad = connection string ตรงๆ. Service account/คำสั่งรัน: `Get-CimInstance Win32_Service | ? Name -match ...`.
> ยืนยันก่อนว่า **ชื่อ DB ที่ได้ = ตัวที่ active จริง** (บางทีมีหลายรุ่น `*_v12/_v13/_v20` — ดูตัวที่ไฟล์ถูกเขียนล่าสุด / ตรงกับเวอร์ชันที่ติดตั้ง).

ถ้า config ถูกล็อก/เข้ารหัส และหา plaintext ไม่เจอ ใช้ **process memory dump**:
1. Task Manager → คลิกขวาโปรเซสที่รันอยู่ → **Create dump file** (ได้ `.DMP` ~ร้อย MB).
2. โปรแกรมถือ connection string สดไว้ใน RAM — ดึงออก (string มักเป็น **UTF-16LE**):
   ```python
   import re
   txt = open('app.DMP','rb').read().decode('utf-16le','ignore')
   m = re.search(r'DRIVER=\{[^}]+\}[^\x00]*?OPTION=\d+', txt)   # หรือ Server=...;User ID=...;Password=...
   # => DRIVER={MySQL ODBC 5.1 Driver};SERVER=LocalHost;DATABASE=...;UID=root;PWD=****;PORT=3306;OPTION=3
   ```
   (รองรับทั้ง ODBC string และ ADO.NET string — เปลี่ยน regex ตามรูปแบบ.)
3. **รหัสที่ได้ → user-secrets เท่านั้น** ห้ามพิมพ์ซ้ำ/เก็บในไฟล์.
> ทำไมเวิร์ค: โปรแกรมต้องถือ plaintext connection string ไว้ใน RAM เพื่อต่อ DB — ไม่ว่า config จะเข้ารหัสแค่ไหน ตอนรันมันอยู่ใน memory.

## Phase 3 — ยืนยันว่าต่อ remote (จากเครื่องเรา) ได้
- MySQL: มี user ที่ host `%` หรือ `192.168.x.%` ไหม (`root@'%'`), พอร์ต 3306 เปิด LAN ไหม.
- ลองต่อ: `pymysql.connect(host=..., user=..., password=..., connect_timeout=8)` → `SELECT 1`.
- ถ้าต่อ remote ไม่ได้เลย: วาง poller ไว้บนเครื่องต้นทางเอง หรือ tap ชั้นล่าง (เช่น RS485→Ethernet converter) — ทางเลือกสุดท้าย.

## Phase 4 — Mirror schema + ข้อมูล เข้าฐานเรา (ฐาน**แยก**)
1. ดึง schema จริง: `information_schema.TABLES/COLUMNS` → counts + ชนิด + PK.
2. Gen DDL ฝั่งเรา (ฐานแยก เช่น `CHR-OEE` คนละ DB กับระบบหลัก) ชื่อตาราง/คอลัมน์เดิม + เพิ่ม `SyncedAt`.
3. **Type map MySQL → SQL Server:**

   | MySQL | SQL Server | หมายเหตุ |
   |---|---|---|
   | int/mediumint | INT | |
   | bigint | BIGINT | |
   | tinyint / bit(1) | TINYINT / BIT | bit อ่านด้วย `(col+0)` กัน driver งง |
   | varchar(n)/char(n) | **N**VARCHAR/NCHAR(n) | N* เสมอ รองรับไทย |
   | text/longtext | NVARCHAR(MAX) | |
   | timestamp/datetime | DATETIME2(0) | |
   | date | DATE | |
   | double/float | FLOAT/REAL | |
   | decimal(p,s) | DECIMAL(p,s) | |
   | blob/binary | VARBINARY(MAX) | |

   - **ไม่ใส่ IDENTITY** (เรา mirror ค่า PK จริงจากต้นทาง ไม่ให้ DB gen เอง).
4. Backfill แบบ **กรองช่วง** (เช่น 2 ปีล่าสุด `WHERE TIME_START >= cutoff`) สำหรับตาราง log; ตาราง master/dictionary เอาครบ.
   - อ่าน MySQL (pymysql) → เขียน SQL Server (pyodbc `fast_executemany` หรือ `SqlBulkCopy`), stream ทีละ 5,000 แถว.
   - `bytes` len≤1 (bit) → แปลงเป็น int; ตั้ง `ConvertZeroDateTime` กัน `0000-00-00`.
5. **Verify**: COUNT ทุกตาราง + ช่วงวันที่ + แถวล่าสุด — เทียบกับต้นทาง.

## Phase 5 — Poller realtime (BackgroundService ใน API ของเรา)
Pattern (ดูตัวอย่างจริง `backend/CHR.Nexus.Api/Services/Oee/OeeSyncService.cs`):
- **INCREMENTAL** (ตาราง log ที่มี PK auto-inc เช่น `INDEX_NO`): `WHERE INDEX_NO > watermark ORDER BY INDEX_NO LIMIT 5000` → bulk copy → **อัปเดต watermark ใน transaction เดียวกับ rows** (crash-safe, ไม่ซ้ำไม่หาย). watermark เก็บใน `dbo.SyncState`.
- seed watermark ตอนเริ่ม = `MAX(INDEX_NO)` ที่มีในฐานเรา (กันดึงซ้ำของที่ backfill แล้ว).
- **LIVE** (ตารางสถานะปัจจุบัน): ดึงหน้าต่างล่าสุด (เช่น 2 วัน) แล้ว DELETE+insert ใน tx เดียว ทุกไม่กี่วิ. *(ระวัง: ถ้าตารางนั้นจริงๆเป็น log ประวัติ ไม่ใช่ scratch → อย่าใช้โหมดนี้ มันจะตัดประวัติทิ้ง — ดู Gotcha ข้อ 1.)*
- **DIMENSION** (master/dictionary): replace ทั้งตารางทุก ~5 นาที.
- ต่อ source **SELECT อย่างเดียว**, try/catch ต่อตาราง (ตารางเสียไม่ล้มตัวอื่น), single-writer.
- **รันที่ไหน:** poller คือโค้ดใน API — sync เฉพาะตอน API รันอยู่. จะ realtime 24 ชม. ต้อง deploy API ตัวที่รันถาวร (pm2/IIS) + set secret บนเครื่องนั้น.

## Phase 6 — ให้มันเดินเองได้จริง + ของไม่หาย
- **Catch-up ชั่วคราว:** poller sync เฉพาะตอน API รัน. ถ้ายังไม่ deploy ถาวร ให้ dึงที่ค้างด้วยการรัน API สั้นๆ (`dotnet run`) จนทัน แล้วปิด. incremental watermark ทำให้รันซ้ำได้ ไม่ซ้ำไม่หาย.
- **Realtime 24 ชม.:** ย้าย poller ไป API ตัวที่รันถาวร (pm2/IIS) + set secret บนเครื่องนั้น. **อย่าให้ 2 เครื่อง sync พร้อมกัน** (เขียน row เดียวกันชนกัน error) — ปิดตัวบนโน้ตบุ๊ก (ลบ secret ออก) เมื่อตัวถาวรรันแล้ว.
- **Backup ปลายทาง:** ฐาน mirror ต้องเข้า backup job เหมือนฐานอื่น (เช็ก `msdb.dbo.backupset`). ตั้ง recovery model = **SIMPLE** ถ้าไม่ได้ทำ log backup (ไม่งั้นไฟล์ log โตไม่หยุด — การเปลี่ยน recovery model/shrink = เปลี่ยนค่าฐาน → ขออนุญาตก่อน).
- **ต้นทางมี backup ไหม:** vendor DB (เช่น MySQL) มักไม่มี backup job. ข้อมูลไม่หายเพราะ mirror ของเรา backup ทุกคืน แต่ **ค่าตั้งของ vendor** (ชื่อเครื่อง/รหัส/ผู้ใช้) อยู่ในฐานต้นทางด้วย — ถ้าเครื่องต้นทางพัง อาจต้องให้ vendor กู้. การ mirror ตลอดเวลาคือ backup ข้อมูลที่ดีสุดที่เราทำได้เองโดยไม่แตะต้นทาง.
- **ขนาด/การโต:** log ปีละไม่กี่ร้อย MB ถือว่าเล็ก. อย่าลบแถวในต้นทางเพื่อลดขนาด (InnoDB ลบแล้วไฟล์ไม่หด + เป็นระบบ vendor ห้ามแตะ). ดูแค่ดิสก์ต้นทางปีละครั้งพอ.

## Safety checklist (ทุกครั้ง)
- [ ] ต้นทาง SELECT เท่านั้น — ไม่มีคำสั่งเขียน/เปลี่ยน config
- [ ] ฐานเราเป็น **DB แยก** ไม่ปนระบบหลัก
- [ ] รหัสอยู่ใน user-secrets/env — ไม่ hardcode/commit/print
- [ ] ใช้ **read-only DB user** (`GRANT SELECT`) แทน root ถ้าทำได้ *(การสร้าง user = เขียนลงต้นทาง → ขออนุญาตเจ้าของก่อน, ย้อนกลับได้ด้วย DROP USER)*
- [ ] ลบ memory dump + ไฟล์ที่มีรหัสทิ้งหลังย้ายรหัสเข้า vault

## Tooling
Python: `pymysql` (source MySQL), `pyodbc` + `ODBC Driver 17 for SQL Server` (dest). .NET: `MySqlConnector` + `Microsoft.Data.SqlClient` (`SqlBulkCopy`). สคริปต์ช่วย (gen DDL / backfill / verify) = pattern ใน Phase 4.

## Gotchas (บทเรียนจริงจากงาน OEE/FIS 2026-12-12)
1. **ตาราง `_temp` ที่จริงเป็นประวัติ**: ถ้า backfill ใส่ 2 ปี (เช่น 736k แถว) แต่ poller treat เป็น LIVE 2 วัน → poller จะ **DELETE ประวัติทิ้งเหลือ 2 วัน** ทันทีรอบแรก. ต้องดูขนาด/ความหมายก่อน: ถ้าใหญ่พอๆกับตารางหลัก = มันคือ log ให้ทำเป็น INCREMENTAL ไม่ใช่ LIVE.
2. **ตารางที่ backfill ได้ 0 แถว** (ไม่มีข้อมูลในช่วง 2 ปี): watermark seed = 0 → poller จะดึง **ประวัติทั้งหมด** (ไม่โดนกรองวันที่). ปกติไม่อันตราย (ได้ข้อมูลเพิ่ม) แต่ให้รู้ไว้.
3. **Timezone**: MySQL `timestamp` อ่านออกมาเป็นเวลา local ของเครื่องต้นทาง — เก็บตามนั้น (ตรงกับที่ระบบเดิมโชว์) อย่าแปลงมั่ว.
4. **ภาษาไทย**: ต่อ MySQL ด้วย `charset=utf8mb4` (MySQL แปลง column charset→connection ให้) — เช็กว่าอ่านไทยออกก่อน backfill.
5. **MySQL เก่า (5.5)**: เช็ก driver version ที่ยังรองรับ (MySqlConnector/ODBC) — ของใหม่บางตัวตัด 5.5 ทิ้ง.
6. **ชื่อ DB หลายรุ่น**: default ในโปรแกรม (`db_fis_mac_v02`) มักไม่ใช่ตัว live จริง (`db_fis_oee_v20_std_...`). ยืนยันด้วยไฟล์ที่เขียนล่าสุด/เวอร์ชันที่ติดตั้ง อย่าเชื่อ default.
7. **คอลัมน์ที่ชื่อชวนเข้าใจผิด**: เช่น `PDT_IP` = ลำดับตัวแปลง ไม่ใช่ IP; `*_temp` อาจเป็นประวัติจริง. เปิดดูค่าจริง + ขนาดก่อนตีความ/เลือกโหมด sync.
8. **log file โตไม่หยุด** (ปลายทาง SQL Server): backfill ทีเดียวเยอะทำ log บวม — ตั้ง recovery SIMPLE หลัง backfill (ขออนุญาตก่อนเพราะเปลี่ยนค่าฐาน).
