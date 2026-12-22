# ติดตั้ง CHW-Nexus ด้วย Docker บน server ใหม่ ฐานข้อมูลเปล่า

> **สถานะจริง (2026-12-22) ให้ทดลองติดตั้งก่อนใช้จริง**
> - ตัวติดตั้งฐานข้อมูลทดสอบบน SQL Server 2022 เมื่อ 2026-12-10 ด้วย**โค้ดเก่า**
> - สคริปต์ชุดหลัง (ขั้นที่ 3) **ยังไม่เคยรันเลย**
> - Docker image ยังไม่เคย build ด้วยโค้ดปัจจุบัน (ผ่านแค่คำสั่ง build ชุดเดียวกันแบบไม่ใช้ Docker)
> - PALLET CONTROL และเมนูของ CHW อยู่ในโค้ดแล้ว แต่สคริปต์ 156, 157 **ยังไม่เคยรันกับ SQL Server จริง**

บริษัท ซีเอชวัฒนายนต์ จำกัด (CH. WATANAYONT CO., LTD.) ชื่อฐานข้อมูลและชื่อทางเทคนิคยังขึ้นต้นด้วย `CHR-Nexus`

**เมนูที่เปิดใช้** (ระบบอื่นถูกซ่อนและเปิดตามที่อยู่เว็บไม่ได้)
- MASTER DATA: Forecast / Order, Customer, Supplier, Part Information, WIP Information, Material Information, Pallet Master
- CIMS: Dashboard, Stock Intelligence, Store (Max-Min) (STORE-FG, STORE-WIP, STORE-MAT, STORE-PANTA), Multi-Scanner, Packing Card, Max-Min Calculator, Pallet Control
- USER MANAGEMENT และ Setup Center (วันทำงานของลูกค้าและของบริษัทเปิดจาก Setup Center)

**เลือกวิธีทำ image**
- **วิธี B (แนะนำ):** build บน PC อีกเครื่อง แล้วคัดลอกไป เพราะ server ไม่ต้องมีอินเทอร์เน็ตหรือซอร์สโค้ด
- **วิธี A:** server มีอินเทอร์เน็ต ให้ clone แล้ว build บน server

**ต้องมีก่อน**
- SQL Server เปิด TCP พอร์ต 1433 และเปิด Mixed Mode (SQL login) ได้ (ทดสอบแค่ 2022)
- server มี Docker + Docker Compose แบบ **Linux containers**
- เครื่องที่รันตัวติดตั้งมี `sqlcmd`, PowerShell และบัญชีที่สร้างฐานข้อมูลได้
- เครื่องที่ build (A = server, B = PC อื่น) มี Git, Docker และอินเทอร์เน็ต

ในคำสั่งทั้งหมด ให้แทนค่าใน `<...>` ด้วยค่าจริง

## 1. ดึงโค้ด
ทำบนเครื่องที่ build
```powershell
git clone https://github.com/pongpakornn/CHNexus-CHW.git; cd CHNexus-CHW
```
ถ้าสำเร็จจะเห็นโฟลเดอร์ `backend`, `frontend`, `database\install`

## 2. สร้างฐานข้อมูลเปล่า
รันจากโฟลเดอร์ repo บนเครื่องที่ต่อ SQL Server ได้ (ถ้าเป็นเครื่องอื่น ให้คัดลอกโฟลเดอร์ `database` ไป)
```powershell
.\database\install\install.ps1 -Server "<SQL-IP>,1433" -DbName CHR-Nexus-CHW -AdminUser admin
```
ระบบจะถามรหัสของ `admin` (8-128 ตัว ภาษาอังกฤษ ห้ามมี `'`)
ถ้าสำเร็จจะเห็น `99_verify: PASS` และ `Done.`

ฐานที่ได้มีผู้ใช้ `admin` คนเดียว ไม่มีข้อมูลบริษัท (สินค้า คลัง ประเภท Kanban ค่าแผนผลิต) และหน้าที่อ่านจาก StorePC จะว่าง

ถ้าขึ้น error
- `database already exists`: ตัวติดตั้งไม่แตะฐานเดิม ให้ใช้ชื่อใหม่ หรือลบฐานเปล่าที่สร้างไม่สำเร็จเอง
- `Nexus.Users is not empty`: ใช้ได้กับฐานใหม่เท่านั้น
- `99_verify` FAIL หลังเริ่มใช้งานแล้ว: ปกติ ใช้ตรวจเฉพาะตอนเพิ่งติดตั้ง

- ค่าเริ่มต้นใช้ Windows login ถ้าใช้ SQL login ให้ตั้ง `$env:SQLCMDUSER` และ `$env:SQLCMDPASSWORD` ก่อน
- ขึ้น error เรื่อง certificate: เติม `-TrustServerCertificate`
- PowerShell ไม่ยอมรันสคริปต์: `Set-ExecutionPolicy -Scope Process RemoteSigned`
- ทดลองติดตั้ง: ใช้ `-DbName CHR-Nexus-CHW-Trial` (ชื่อต้องขึ้นต้น `CHR-Nexus`) และใช้ชื่อเดียวกันในทุกขั้น

**สร้าง login ของโปรแกรม (ห้ามใช้ `sa`)** รันใน SSMS
```sql
USE master;
CREATE LOGIN chrnexus_chw_app WITH PASSWORD = '<APP-PASSWORD>';
USE [CHR-Nexus-CHW];
CREATE USER chrnexus_chw_app FOR LOGIN chrnexus_chw_app;
ALTER ROLE db_owner ADD MEMBER chrnexus_chw_app;
```
ถ้าสำเร็จจะเห็น `Commands completed successfully`

`db_owner` ให้เฉพาะฐานนี้ เหมือนฐานทดสอบของโครงการ ยังไม่ได้พิสูจน์ว่าลดสิทธิ์ลงกว่านี้แล้วทุกหน้ายังทำงาน

## 3. รันสคริปต์ชุดหลัง
**รันให้ครบก่อนเปิด API ครั้งแรก** เพราะ API จำว่า "ไม่มีตาราง" ไว้จนกว่าจะ restart

เปิดไฟล์ใน `database\nexus\` ด้วย SSMS เลือกฐาน `CHR-Nexus-CHW` แล้วรันตามลำดับในตาราง

- ช่อง `@Commit` = `1`: ในไฟล์เป็น `@Commit = 0` ให้แก้เป็น `1` ก่อนบันทึกจริง **ถ้าเป็น 0 สคริปต์จบโดยไม่มี error แต่ไม่บันทึกอะไร** แล้วตัวถัดไปที่ต้องใช้จะไม่ยอมรัน
- ช่อง `@Commit` = ไม่มี: รันแล้วบันทึกทันที
- **ห้ามรัน `76_Master_Zones_From_MachineStd`** (เลข 76 ซ้ำกัน ตัวนี้คือ ZONE ของ CHR)
- ห้ามรันไฟล์อื่นนอกตาราง โดยเฉพาะ **176 และ 199 (ลบข้อมูล)**

ถ้าสำเร็จจะเห็น ไม่มีข้อความ error สีแดง ถ้ามี ให้หยุดและส่งข้อความนั้นให้ทีมพัฒนา
หลังขั้นนี้ `99_verify.sql` จะ FAIL ซึ่งปกติ เพราะใช้ตรวจได้เฉพาะทันทีหลัง `install.ps1`

| ลำดับ | สคริปต์ (.sql) | @Commit | ต้องมีก่อน / หมายเหตุ |
|---|---|---|---|
| 1 | 76_Picking_Run | ไม่มี | เลขรันของ PICKING |
| 2 | 167_Bom_Step_Kinds | ไม่มี |  |
| 3 | 170_Oee_Alert_Settings | ไม่มี |  |
| 4 | 171_Model_Line_Master | 1 |  |
| 5 | 172a_System_Pins_Schema | 1 |  |
| 6 | 174_Model_Items | 1 |  |
| 7 | 175_Zone_Sub_Areas | 1 | 171 |
| 8 | 178_Zone_Area_Shape | 1 | 171 |
| 9 | 179_Model_Item_Height | 1 | 174 |
| 10 | 181_Company_Shifts | 1 | ใส่กะ 08-20 / 20-08 ถ้า CHW ต่าง แก้ก่อนรัน |
| 11 | 186_OEE_Into_Nexus_Schema | 1 |  |
| 12 | 190_NPI_Schema | 1 |  |
| 13 | 191_NPI_Seed | 1 | 190 · บรรทัด 112 มีตัวย่อลูกค้า TMT / STM ถ้าไม่เอา แก้ก่อนรัน |
| 14 | 192_NPI_Prep_Headings | 1 | 190, 191 |
| 15 | 193_Npi_Response_Pool | 1 | 190 |
| 16 | 194_Model_Line_Flex | 1 | 174 |
| 17 | 195_Model_Line_Group_Lock | 1 | 194 |
| 18 | 196_Model_Line_Floor_Fill | 1 | 195 |
| 19 | 197_Model_Line_Structures | 1 | 195 |
| 20 | 198_Kanban_Flow_SubZone | 1 |  |
| 21 | 200_PC_Tp_Routes | 1 |  |
| 22 | 201_Bom_Step_Zone_Locations | ไม่มี |  |
| 23 | 203_Kanban_Main | 1 |  |
| 24 | 204_Kanban_SubZone | 1 | คู่กับ 171 + 175 |
| 25 | 156_Pallet_Control | ไม่มี | PALLET CONTROL รันหลัง 204 |
| 26 | 157_Pallet_Master_Scan | ไม่มี | 156 |

ฐานที่รันลำดับ 1-24 ไปแล้ว ให้รันเพิ่มเฉพาะ 156 และ 157

## 4. ค่าเริ่มต้น Max-Min
ถ้าไม่มีสูตรเริ่มต้น การคำนวณ Max-Min จะไม่อัปเดตอะไรเลย รันใน SSMS (**SQL นี้ยังไม่เคยรันกับฐานจริง**)
```sql
USE [CHR-Nexus-CHW];
IF NOT EXISTS (SELECT 1 FROM Nexus.MaxMinFormulas WHERE IsDefault = 1)
  INSERT INTO Nexus.MaxMinFormulas (FormulaName, QuantitySource, RoundMode, DefaultMaxDays, DefaultMinDays, DefaultWorkdays, IsDefault, UpdatedBy, UpdatedDate)
  VALUES (N'STANDARD', 'ORDER', 'UP', 3, 1, 21, 1, 'SYSTEM', GETDATE());
```
ถ้าสำเร็จจะเห็น `1 row affected`
Max 3 วัน, Min 1 วัน, ทำงาน 21 วัน คือค่าเริ่มต้นของโปรแกรมเดิม CHW เปลี่ยนได้

## 5. ทำ image

**วิธี B** (บน PC ที่ build)
```powershell
.\scripts\docker-build-save.ps1
```
ถ้าสำเร็จจะเห็น `IMAGE_TAG=<tag>` และโฟลเดอร์ `dist\chr-nexus-<tag>\`
คัดลอกทั้งโฟลเดอร์ไป server แล้วทำขั้นต่อไป**ในโฟลเดอร์นั้น**

**วิธี A** ทำขั้นต่อไปในโฟลเดอร์ repo บน server (build ในขั้นที่ 7)

## 6. ตั้งค่า .env
```powershell
Copy-Item .env.example .env; notepad .env
```
ใส่ให้ครบ (บรรทัดละค่า ห้ามตัดบรรทัด)
```
COMPOSE_PROJECT_NAME=chr-nexus
IMAGE_TAG=<B: tag จากขั้นที่ 5 / A: v1>
CONNECTIONSTRINGS_MAIN=Server=<SQL-IP>,1433; Database=CHR-Nexus-CHW; User ID=chrnexus_chw_app; Password=<APP-PASSWORD>; TrustServerCertificate=True;
JWT_KEY=<สุ่มใหม่ 32 ตัวขึ้นไป>
CORS_ORIGIN_0=http://<server-ip>:3200
CORS_ORIGIN_1=http://<server-name>:3200
STOREPC_DATABASE=CHR-Nexus-CHW
```
- สุ่ม `JWT_KEY`: `$b=New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)` (Linux: `openssl rand -base64 48`)
- `<SQL-IP>` ห้ามใช้ `localhost` เพราะใน container หมายถึงตัว container เอง
- รหัสผ่านไม่ควรมี `$ ; ' "`
- `COMPOSE_PROJECT_NAME` ห้ามเปลี่ยนภายหลัง ไม่งั้นระบบจะสร้างที่เก็บไฟล์ใหม่ที่ว่างเปล่า
- ห้าม commit หรือส่งต่อไฟล์ `.env`
- ระบบรันในโหมด `Test` (ตั้งไว้ในไฟล์ compose ให้คงไว้) คือใช้ `appsettings.Test.json` และค่าจาก `.env` ไม่อ่าน `appsettings.Local.json`

## 7. เปิดระบบ
**วิธี B**
```powershell
.\docker-load-run.ps1 chr-nexus-<tag>.tar.gz
```
ถ้าสำเร็จจะเห็น `OK: API healthy`
Linux (ไม่มี PowerShell): `docker load -i chr-nexus-<tag>.tar.gz && docker compose -f docker-compose.server.yml up -d`

**วิธี A**
```powershell
docker compose up -d --build
```
ถ้าสำเร็จจะเห็น `proxy`, `api`, `web` เป็น `Started`

**ตรวจบน server**
```powershell
Invoke-RestMethod http://localhost:5280/api/health
```
ถ้าสำเร็จจะเห็น `ok = True` (Linux: `curl http://localhost:5280/api/health`)
ถ้าไม่ตอบ ดู log: `docker compose logs --tail 40 api` (วิธี B เติม `-f docker-compose.server.yml` หลัง `compose` ทุกคำสั่ง)

## 8. ล็อกอินครั้งแรก แล้วลบรหัสแบบอ่านได้
เปิด `http://<server-ip>:3200` ล็อกอินด้วย `admin` และรหัสจากขั้นที่ 2
ถ้าสำเร็จจะเห็น หน้าหลักของระบบ
ถ้าล็อกอินไม่ได้: health ตอบ OK ไม่ได้แปลว่าต่อฐานได้ ให้เช็ก `CONNECTIONSTRINGS_MAIN` และ firewall 1433 แล้ว `docker compose up -d` ใหม่

จากนั้นทำในวันเดียวกัน (รันที่โฟลเดอร์ `database\install`)
```powershell
sqlcmd -S "<SQL-IP>,1433" -E -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 40_after_first_start.sql
```
ถ้าสำเร็จจะเห็น `Plain passwords cleared: 1` แล้วลองล็อกอินอีกครั้ง
ถ้าขึ้น `PasswordHash NULL`: `docker compose restart api` รอ 10 วินาที แล้วรันใหม่
ใช้ SQL login: ตัด `-E` และตั้ง `$env:SQLCMDUSER` / `$env:SQLCMDPASSWORD` · certificate error: เติม `-C`

## 9. สร้างคลัง
ล็อกอินเป็น `admin` ไปที่เมนู CIMS > **Store (Max-Min)** > **All Stores** > **Add Stock** > **NEW STOCK** สร้าง 4 คลัง ใช้ STOCK CODE ตามนี้เป๊ะ ๆ

| STOCK CODE | STOCK TYPE (แนะนำ) | STOCK (COIL) |
|---|---|---|
| `STORE-FG` | PRODUCT | ไม่ติ๊ก |
| `STORE-WIP` | WIP | ไม่ติ๊ก |
| `STORE-MAT` | MATERIAL | ติ๊ก |
| `STORE-PANTA` | MATERIAL | ติ๊ก |

STOCK TYPE ใช้เป็นไอคอนเป็นหลัก ค่าในตารางเป็นข้อแนะนำ (ดูจากชื่อคลัง) ส่วน STOCK (COIL) ของ MAT / PANTA จำเป็นสำหรับเมนูจัดการ Coil
ถ้าสำเร็จจะเห็น `สร้างคลัง <CODE> สำเร็จ`

จากนั้น **ก่อนใส่สินค้าตัวแรก** ตั้งคลังหลัก (หน้าเว็บสร้างคลังเป็น "ไม่ใช่คลังหลัก" เสมอ) รันใน SSMS (**SQL นี้ยังไม่เคยรันกับฐานจริง**)
```sql
USE [CHR-Nexus-CHW];
UPDATE Nexus.Stocks SET IsMain = 1 WHERE StockCode = 'STORE-MAT' AND NOT EXISTS (SELECT 1 FROM Nexus.Stocks WHERE IsMain = 1);
```
ถ้าสำเร็จจะเห็น `1 row affected`
เหตุผล: คลังหลักเก็บยอดไว้คนละตารางกับคลังอื่น เปลี่ยนทีหลังยอดสต็อกจะปนกัน

**Packing Card:** ยังไม่มีข้อมูล ที่ CHR การ์ดมาจาก ERP แต่ CHW ยังไม่ได้ต่อ ERP และยังไม่ได้ตัดสินใจว่าจะใช้ข้อมูลจากไหน

**Pallet Control:** ไม่มีฐานพาเลทเดิมให้ดึง ลงทะเบียนพาเลทที่ MASTER DATA > **Pallet Master** ทีละรายการ หรือด้วย **IMPORT EXCEL** (ปุ่ม SYNC ถูกซ่อน)

## 10. เปิดพอร์ต 3200
PowerShell แบบ Administrator บน server
```powershell
New-NetFirewallRule -DisplayName "CHR-Nexus 3200" -Direction Inbound -Protocol TCP -LocalPort 3200 -Action Allow -Profile Domain,Private
```
ถ้าสำเร็จจะเห็น เครื่องอื่นใน LAN เปิด `http://<server-ip>:3200` ได้
Linux: Docker เปิดพอร์ตให้เอง ถ้าจะจำกัดผู้เข้าใช้ ให้ทำที่ firewall ของเครือข่าย

## 11. สำรองข้อมูล (ต้องทำทั้งสองอย่าง)
**ฐานข้อมูล** (ไฟล์ `.bak` อยู่บนเครื่อง SQL Server)
```powershell
sqlcmd -S "<SQL-IP>,1433" -E -b -Q "BACKUP DATABASE [CHR-Nexus-CHW] TO DISK = N'<D:\Backup>\CHR-Nexus-CHW.bak' WITH INIT"
```
ถ้าสำเร็จจะเห็น `BACKUP DATABASE successfully processed`

**ไฟล์รูป / แชท / ลายเซ็น** (volume `chr-nexus_chr_data`)
```powershell
mkdir backup -Force; docker run --rm -v chr-nexus_chr_data:/data:ro -v "${PWD}/backup:/backup" nginx:1.31.11-alpine tar czf /backup/chr_data.tar.gz -C /data .
```
ถ้าสำเร็จจะเห็น ไฟล์ `backup\chr_data.tar.gz`
**ห้ามใช้ `docker compose down -v`** เพราะจะลบ volume นี้

## 12. อัปเดต และย้อนกลับ
สำรองตามขั้นที่ 11 ก่อนทุกครั้ง และถ้ารุ่นใหม่มีสคริปต์ฐานข้อมูล ให้รันก่อน

**อัปเดต วิธี B:** ทำขั้นที่ 5 ใหม่ คัดลอกโฟลเดอร์ใหม่ไป server ก๊อป `.env` เดิมมาใส่ แก้ `IMAGE_TAG` แล้วทำขั้นที่ 7 (เก็บโฟลเดอร์เก่าไว้)

**อัปเดต วิธี A:** แก้ `IMAGE_TAG` เป็นค่าใหม่ (เช่น `v2`) ก่อน แล้ว
```powershell
git pull; docker compose up -d --build
```
ถ้าสำเร็จจะเห็น health ตอบ `ok = True`

**ย้อนกลับ**
- วิธี B: เข้าโฟลเดอร์เก่า แล้ว `docker compose -f docker-compose.server.yml up -d`
- วิธี A: แก้ `IMAGE_TAG` กลับเป็นค่าเก่า แล้ว `docker compose up -d` (**ไม่ใส่** `--build`)

ถ้าสำเร็จจะเห็น ระบบกลับเป็นรุ่นเดิม การย้อน image **ไม่ย้อนฐานข้อมูล** ถ้ารันสคริปต์ไปแล้ว ให้ปรึกษาทีมพัฒนาก่อน (restore `.bak` จะเสียข้อมูลที่กรอกหลังสำรอง)

---
© 2026 CHW-Nexus • CH. WATANAYONT CO., LTD.  
BY CH. RADIATORS CO., LTD. • Pongpakorn
