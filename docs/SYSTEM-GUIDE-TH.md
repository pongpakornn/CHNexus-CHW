# CHR-Nexus — คู่มือทำความเข้าใจระบบ (สำหรับผู้รับช่วงพัฒนา)

สรุปจากการอ่านโค้ด 2026-11-28 (ยังไม่ได้ดูค่าจริงในฐานข้อมูล) · file:line อ้างอิงจาก `backend/CHR.Nexus.Api/`

## 1. ระบบนี้คืออะไร
- เว็บที่ย้ายมาจากโปรแกรม WPF **CIMS – Inventory Management** (เงื่อนไขเดิมย้ายมาทั้งชุด) แล้วโตเป็น MES เล็ก ๆ: EDP, Production Plan, Chem Control, PC Work Order, MFG Kanban
- Frontend: Next.js 16 + React 19 (`frontend/`) · Backend: ASP.NET Core .NET 10 + SqlClient (`backend/CHR.Nexus.Api/`) · DB: SQL Server `192.168.10.56` ฐาน `CHR-Nexus`
- เบราว์เซอร์คุยกับ Next อย่างเดียว Next ส่งต่อ `/api/*` ไป API (`frontend/next.config.ts`)
- โครงไฟล์ backend แยกตามระบบ: `Controllers/<ระบบ>/` → `Services/<ระบบ>/` (logic + SQL) → `Models/<ระบบ>/`

## 2. การรัน
| โหมด | คำสั่ง | Web | API |
|---|---|---|---|
| Dev | `npm run dev` | 3000 | 5080 |
| Test | `npm run dev:test` (ต้องมีฐาน `CHR-Nexus-Test`) | 3100 | 5180 |
| Production | `deploy-pm2.cmd` (pm2) | 3003 | 5004 |

- Dev กับ Production อยู่ **เครื่องเดียวกัน** (.56) และ dev ใช้ฐานจริง → ระวังการสแกน/บันทึกตอนทดสอบ
- `deploy-pm2.cmd` เรียก `ecosystem.config.js` แต่ไฟล์นี้ **ไม่มีใน repo** ต้องหาจากเครื่อง server
- API ไม่ยอมเปิดถ้าชื่อฐานไม่ขึ้นต้น `CHR-Nexus` (`Program.cs:26`) · ฐาน ERP อ่านอย่างเดียว
- รหัสผ่านฐาน/JWT อยู่ใน user-secrets หรือ `appsettings.Local.json` (ไม่อยู่ใน git)

## 3. ฐานข้อมูล
| ฐาน | ใช้ทำอะไร |
|---|---|
| `CHR-Nexus` | ฐานหลัก อ่าน/เขียน (ลอกมาจาก CIMS แล้วเปลี่ยน schema เป็น `Nexus`) |
| `StorePC` | คลัง STORE-PC/FG ของโปรแกรม .exe เก่า — อ่านผ่าน view และ **เขียนจริง** ตอนสแกน STORE-FG |
| `EDP_SYSTEM` | สคริปต์ 30/49 ลอกข้อมูลแผน EDP เข้ามา |
| ERP `CHR` (192.168.10.10) | อ่านอย่างเดียว ใช้ทำ Pick List |
| `CIMS` | ต้นฉบับ ห้ามแตะ |

schema ใน CHR-Nexus: `Nexus` (ตารางเดิม CIMS) · `Master` · `EDP` · `ProductionPlan` · `ChemControl` · `PC` · `Kanban`

สคริปต์แก้ฐาน: `database/nexus/01..76` รันตามเลข · บางตัวมี `_rollback.sql` · เลข 39/49 ซ้ำ, 55/64 ไม่มี · **76 ยังไม่ได้รัน**

### ตารางหลักของ Stock
- `Nexus.Stocks` = รายชื่อคลัง (Unit ต่อคลัง เช่น KG, `IsMain`, `AllowDecimal`, `CountCoil`, ช่องทางรับ/จ่าย)
- ยอดคงเหลือ: คลังหลัก (MAT) = `Nexus.Parts.StockQuantity` · คลังอื่น = `Nexus.PartStocks.Quantity`
- ประวัติ: `Nexus.ScanTransactions` (ทุกการสแกน), `StockTransfers`, `ScanAdjustments`, `SystemLogs`
- Coil รายป้าย: `Nexus.Coils` (CoilNo ไม่ซ้ำ, WeightKG, IN/OUT) + `Nexus.CoilMoves` (ทุกความเคลื่อนไหว)

## 4. สิทธิ์
- Login → JWT ใน cookie `chr_token` (12 ชม.) · สิทธิ์โหลดใหม่ทุก 15 วิ
- **Level 1 = admin ผ่านทุกอย่าง** · Level 2/3 ได้เฉพาะที่ติ๊กใน `Nexus.Permissions` (View/Add/Edit/Delete/Approve ต่อ SystemId)
- สิทธิ์ต่อคลัง: SystemId = รหัสคลัง (`StockModel.cs:178`) · แก้จำนวน = Edit+Approve · จัดการ Coil = Edit+Approve
- สแกนได้คลังไหน: `Nexus.UserScanStocks` (ไม่มีแถว = สแกนไม่ได้)

## 5. Flow หลัก
**A. สแกนเข้า (IN)** `/cims/scanner` → `POST /api/scanner/scan` → `ScanProcessor.Process()` → อ่าน QR (Pick List / ป้าย Supplier / QR ระบบ) → หา Part → `ScanService.UpdateStock` เพิ่มยอด + บันทึก `ScanTransactions`

**B. สแกนออก (OUT)** หน้าเดียวกัน โหมด OUT → เช็กยอดพอ → ลดยอด → บันทึก · ถ้าคลังเปิด AutoPR จะสร้าง PR ให้อัตโนมัติ
- โหมด **REMAINDER (เศษ)** = สแกนแล้ว **พิมพ์จำนวนเอง** (`ScanProcessor.cs:267-279`)

**C. รับ Coil เข้า STOCK-MAT** สแกนป้าย Panta → สร้างแถว `Coils` + ตัด Master Coil จาก STOCK-PANTA · ตัดไม่ได้ → ไปรอใน NOT DEDUCTED ให้คนมีสิทธิ์ Approve

**D. MIN Alert** `MinWatchService` เช็กทุก 5 นาที → ต่ำกว่า MIN ครบ N วัน → popup ให้กรอกเหตุผล → เซ็นตามลำดับ

**E. PR** `/cims/pr` สร้าง/อนุมัติ → export เป็น Excel ให้ RPA bot

## 6. เรื่องที่ควรรู้ก่อนแก้
- งานรอบ audit ตรวจแค่ build ผ่าน — ยังไม่เคยลองในเบราว์เซอร์/กับฐานจริง
- มีงานยังไม่ commit หลายไฟล์บน main (ดู `git status`)
- รหัสผ่านยังเก็บแบบข้อความธรรมดาคู่กับ hash (ใช้ร่วมกับ CIMS)
- เทส: `cd frontend; npm test` และ `dotnet test backend\CHR.Nexus.Api.Tests` — ไม่มีเทสที่แตะฐานข้อมูล
- รายการเรื่องค้างตัดสินใจ: `HANDOFF.md` หัวข้อ "Open decisions for the owner"
