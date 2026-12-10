# CHR-NEXUS

<img src="frontend/public/icons/app-192.png" alt="CHR-Nexus" width="72" align="right" />

ระบบ ERP : องค์กรปัจจุบัน เพื่อพัฒนาระบบการทำงานให้มีประสิทธิภาพเเละออกแบบมาให้เพื่อให้ผู้ใช้งานสามารถทำงานได้ง่ายมากยิ่งขึ้นจัดการข้อมูลออกแบบข้อมูลเเละลดเวลาในการทำงาน เพิ่มประสิทธิภาพในการทำงาน เสริมการพัฒนาระบบ ที่ไม่เคยมีใช้งานให้มีระบบเข้ามาช่วยจัดการเเละ Control ดำเนินการได้อย่างมีประสิทธิภาพมากยิ่งขึ้น

**ระบบกลาง CHR-Nexus** เริ่มจากระบบ Stock: ย้ายทุกฟังก์ชันของโปรแกรม WPF **CIMS - Inventory Management**
([CIMS-InventoryManagement](https://github.com/pongpakornn/CIMS-InventoryManagement)) มาเป็น Web App ใช้งานได้ทุกขนาดจอ (Windows / Mac / มือถือ)
— **เงื่อนไขการทำงานเดิมทุกข้อ** (ไฟล์ Service เดิมย้ายมาทั้งชุด)

| ส่วน | เทคโนโลยี | โฟลเดอร์ |
|---|---|---|
| Frontend | Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 | `frontend/` |
| Backend API | ASP.NET Core (.NET 10) + Dapper / SqlClient | `backend/CHR.Nexus.Api/` |
| Database | SQL Server `192.168.10.56` → ฐาน **`CHR-Nexus`** schema `Nexus` (สร้างจาก `CIMS`) | `database/` |

## โครงสร้าง Backend (แยกตามระบบ: เปิด folder ชื่อระบบ = เจอทุกไฟล์ของระบบนั้น)

`backend/CHR.Nexus.Api/`
- `Controllers/<ระบบ>/` = API เช่น `Controllers/Dashboard/DashboardController.cs`, `Controllers/Scanner/ScannerController.cs`
- `Models/<ระบบ>/` = ข้อมูล เช่น `Models/Dashboard/DashboardModel.cs`, `Models/Users/UserSession.cs`
- `Services/<ระบบ>/` = logic + SQL เช่น `Services/Dashboard/DashboardService.cs`, `Services/Scanner/ScanProcessor.cs`
  (`Services/Erp/` = อ่าน ERP อย่างเดียว · `Services/Import/` = Import Excel ทุกแบบ · `Services/Chat/`, `Services/Store/` ฯลฯ)
- `Auth/` = Login (JWT ใน Cookie HttpOnly), ผู้ใช้ต่อ Request, สิทธิ์ (`/api/me`)
- `Infrastructure/` = ของกลางทั้งระบบ: Connection (`GlobalConfig`), ที่เก็บไฟล์ (`Storage`), Bug Log, Live, Presence, Middleware
- `Helpers/` = ฟังก์ชันเล็ก ๆ ใช้ร่วมกัน
- namespace เดิม (`Nexus.*` / `CHR.Nexus.Api.Web*`) ไม่เปลี่ยนตามที่อยู่ไฟล์ — ย้ายไฟล์ได้โดยไม่ต้องแก้โค้ดที่เรียกใช้

ระบบที่มี: ActivityLog · Auth/Users · BugLog · Chat · CustomFields · Dashboard · Erp · Export · Forecast · Images · Import · Live · Lookup · MaxMin · Notifications · PickList · PR · Products · Scanner · Setup · Stock · Store · Support

## โครงสร้าง Frontend

`frontend/src/`
- `app/(app)/<ระบบ>/` = หน้าของแต่ละระบบ + ชิ้นส่วนที่ใช้เฉพาะหน้านั้น (dashboard, store, scanner, inventory, users …)
- `components/<ชนิด>/` = ชิ้นส่วนที่ใช้ร่วมกัน
  - `layout/` (Shell, Page, Providers, AppGate) · `sidebars/` (Sidebar) · `buttons/` (ChoiceCard) · `button-action/` (RowAction)
  - `dropdowns/` (Select, MenuSelect, PartPicker) · `menus/` (DotsMenu, ActionMenu, SlideMenu) · `modals/` (Modal, Dialogs, CalcChoiceModal)
  - `forms/` (Checkbox, DateField, DateRange) · `tables/` (FitTables, Pager, GroupRow) · `cards/` (StockTile) · `charts/`
  - `chat/` · `notifications/` (Bell, Toasts) · `profile/` · `icons/` · `print/` (PickSheets, QrImage)
- `lib/` = เรียก API, auth, format, hooks

## เริ่มใช้งาน (เครื่อง Dev)

```bash
npm run dev      # รันจากโฟลเดอร์ไหนก็ได้ในโปรเจค (root / frontend / backend)
```

เปิด API (ASP.NET :5080) + Web (Next.js :3000) พร้อมกันในคำสั่งเดียว — Ctrl+C ปิดทั้งคู่
- ครั้งแรกติดตั้ง `frontend/node_modules` ให้เอง / API เปิดอยู่แล้ว (เช่นใน Visual Studio) = ใช้ตัวนั้น
- เครื่องอื่นในวง LAN เปิดได้ที่ `http://<IP เครื่องนี้>:3000` (หน้าจอแสดง IP ให้ตอนเริ่ม)
  ถ้าเครื่องอื่นเปิดไม่ได้ = Windows Firewall บล็อกพอร์ต 3000 ให้อนุญาต (PowerShell แบบ Admin):
  `New-NetFirewallRule -DisplayName "CHR-Nexus Dev 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Domain,Private`
- รันแยกได้: `npm run dev:web` / `npm run dev:api`

**เครื่องใหม่** (ต้องมี Node.js 20.9+ และ .NET 10 SDK) ตั้งค่าครั้งเดียว — ค่าจริงเก็บใน user-secrets ไม่ขึ้น GitHub:

```bash
cd backend/CHR.Nexus.Api
dotnet user-secrets set "ConnectionStrings:Main" "Server=192.168.10.56; Database=CHR-Nexus; User ID=...; Password=...; TrustServerCertificate=True;"
dotnet user-secrets set "Jwt:Key" "<สุ่มอย่างน้อย 32 ตัวอักษร>"
```

Server จริง: ใช้ `appsettings.Local.json` หรือ Environment Variables (`ConnectionStrings__Main`, `Jwt__Key`) และตั้ง `API_URL` ให้ Frontend

## เปิดอินสแตนซ์ทดสอบ (`npm run dev:test`)

ใช้ทดสอบโปรแกรมบนเครื่องเดียวกับระบบจริง (pm2 เสิร์ฟ web 3003 / api 5004 จากโฟลเดอร์ repo นี้ — ดู `deploy-pm2.cmd`) โดยไม่ชนกัน

```bash
npm run dev:test   # web http://localhost:3100 · api http://localhost:5180 · ASPNETCORE_ENVIRONMENT=Test
```

> ⚠️ ยังไม่เคยรัน `npm run dev:test` ครบวงจร (ยังไม่มีฐานทดสอบจริงให้ลอง) — ขั้นตอนด้านล่างเขียนตามโค้ด ไม่ใช่ผลทดสอบ

**ตั้งค่าครั้งเดียว (ผู้ใช้ทำเอง)**
1. **ลอกชุดฐานทดสอบ** — `database/test-instance-create.sql` ใน SSMS (ต่อ SQL ตัวเดียวกับฐานจริง ด้วย Login sysadmin) → Execute
   ลอก 4 ฐานในรอบเดียวด้วย `BACKUP ... COPY_ONLY` → `RESTORE` เป็นชื่อใหม่ (ฐานจริงอ่านอย่างเดียว ไม่ถูกแก้):
   `CHR-Nexus → CHR-Nexus-Test` · `StorePC → StorePC-Test` · `StoreSP → StoreSP-Test` · `StoreWIP → StoreWIP-Test`
   `@refresh` = `0` ฐานที่มีอยู่แล้วจะถูกข้าม · `1` = DROP แล้วลอกใหม่ (ใช้รีเฟรชข้อมูลทดสอบ)
2. **ชี้ view ที่ข้ามฐานให้ถูกตัว** — `database/test-instance-storepc.sql` ต่อไปที่ **CHR-Nexus-Test** แล้ว Execute
   `Nexus.vw_StorePcLive` อ่าน `StorePC.dbo.MST_PART` และ `Nexus.vw_StockMonitoring` อ้างต่ออีกชั้น (เกือบทุกหน้าถาม view นี้)
   `@storePcDb = N'StorePC-Test'` = ชี้ไปสำเนา · `NULL` = ทำ view ว่าง สำหรับที่ที่ไม่มีฐาน StorePC เลย
3. **สร้าง SQL Login ของชุดทดสอบ** — `database/test-instance-logins.sql` (Login sysadmin) ใส่รหัสผ่าน 2 ช่องบนหัวไฟล์ แล้ว Execute
   ได้ `chrnexus_test_app` (db_owner) และ `chrnexus_test_read` (db_datareader) **ผูกเฉพาะฐานที่ลงท้าย `-Test`** เท่านั้น
   ทั้งคู่เข้า `CHR-Nexus` / `CIMS` / `StorePC` ของจริงไม่ได้ (ตรวจได้ด้วย `sqlcmd -d CHR-Nexus` → `Cannot open database`)
4. สร้าง `backend/CHR.Nexus.Api/appsettings.Test.Local.json` (git ไม่เก็บ) ใส่:
   - `ConnectionStrings:Main` ของฐานทดสอบ — **ชื่อฐานต้องขึ้นต้นด้วย `CHR-Nexus`**
   - `Jwt:Key` สุ่มยาว ≥ 32 ตัว **คนละค่ากับของจริง** (คุกกี้ไม่แยกตามพอร์ต — `Jwt:CookieName = chr_token_test` แยกชื่อให้แล้ว แต่ถ้า Key เหมือนกัน token ของสองระบบใช้ข้ามกันได้)
   - `ConnectionStrings:Erp` ปล่อยว่าง

   ```json
   {
     "ConnectionStrings": {
       "Main": "Server=192.168.10.56; Database=CHR-Nexus-Test; User ID=chrnexus_test_app; Password=...; TrustServerCertificate=True;",
       "Erp": ""
     },
     "Jwt": { "Key": "<สุ่มยาว 32+ ตัว คนละค่ากับของจริง>" }
   }
   ```
5. สร้างโฟลเดอร์ `C:\CHR-Nexus-Test\` (ที่เก็บไฟล์ทั้งหมดของตัวทดสอบ ตามที่ `appsettings.Test.json` ระบุ)
6. เช็กว่าเครื่องไม่ได้ตั้ง environment variable `ConnectionStrings__Main` ไว้ — มันจะทับค่าใน `appsettings.Test.json`
7. `npm run dev:test`

**สิ่งที่โหมด Test แยกให้**
- `dev.mjs --test`: พอร์ต 3100 / 5180 (env `PORT` / `API_URL` ยัง override ได้), ใช้ `dotnet run --launch-profile test`
- ไม่โหลด `appsettings.Local.json` (กันค่าฐานจริงรั่วเข้า) — โหลด `appsettings.Test.Local.json` แทน
- Web ใช้โฟลเดอร์ build แยก `.next-test` (`NEXT_DIST_DIR`; `npm run dev` ใช้ `.next-dev`) เพราะ `frontend/.next` คือโฟลเดอร์ที่ pm2 เสิร์ฟเว็บจริง — รัน dev ทับ = เว็บจริงพัง
- ฐาน `StorePC` แยกตัว: `StorePc:Database` (ตั้งไว้ `StorePC-Test` ใน `appsettings.Test.json`) — คำสั่ง `StorePC.dbo.*` ทั้งหมดถูกเปลี่ยนชื่อฐานตอนรันผ่าน `StorePcWrite.Fix()` · ถ้าโหมด Test ยังชี้ `StorePC` ของจริง `StorePcWrite.Disabled` จะปฏิเสธการเขียนพร้อมข้อความภาษาไทย
- โฟลเดอร์ Upload/Export ชั่วคราวแยก: `%TEMP%\CHR-Nexus-Upload-Test`, `%TEMP%\CHR-Nexus-Export-Test`
- Storage ทุกตัวชี้ `C:\CHR-Nexus-Test\...` (ไม่ใช่ UNC 192.168.10.56 จริง), `Storage:DirectExcelRoots` ว่าง, CORS อนุญาตเฉพาะ `http://localhost:3100`

**ข้อจำกัด — ยังติดตั้งให้บริษัทอื่นจากศูนย์ไม่ได้**
- `database/nexus/01_Create_CHR-Nexus.sql` **ไม่ใช่สคริปต์สร้างฐานจากศูนย์** — มัน BACKUP ฐาน `CIMS` แล้ว RESTORE เป็น `CHR-Nexus` + เปลี่ยน schema จึงใช้กับบริษัทที่ไม่มี CIMS ไม่ได้ และหยุดทำงานถ้ามีฐาน `CHR-Nexus` อยู่แล้ว
- migration `database/nexus/02_*` ถึง `75_*` รันเรียงตามเลข บางไฟล์บังคับ `DB_NAME() = 'CHR-Nexus'` จึงใช้กับฐานชื่ออื่นไม่ได้ทันที
- ถ้าจะติดตั้งให้บริษัทอื่น ต้องทำสคริปต์ schema + seed จากศูนย์ก่อน (**ยังไม่ได้ทำ**)

## 🔒 แยกจากระบบที่ใช้งานจริง

- API **ไม่ยอมเริ่มทำงาน** ถ้าชื่อฐานใน `ConnectionStrings:Main` ไม่ขึ้นต้นด้วย `CHR-Nexus` (เช่น `CHR-Nexus-Test` ใช้ได้) — ห้ามแตะฐาน `CIMS` ของระบบจริง
- **ERP `192.168.10.10` = อ่านอย่างเดียว** (ยืมข้อมูลมาแสดง / ปริ้น Pick List) ทุกคำสั่งผ่าน `ErpReadOnly`: SELECT เท่านั้น + Rollback ทุกครั้ง
  แนะนำให้ใช้ Login ของ ERP ที่มีสิทธิ์แค่ `db_datareader` ตั้งค่าเอง (ห้ามใส่รหัสผ่านในไฟล์ที่ขึ้น GitHub):
  `dotnet user-secrets set "ConnectionStrings:Erp" "Server=192.168.10.10; Database=CHR; User ID=...; Password=...; TrustServerCertificate=True;"`
  ไม่ตั้ง = หน้า Pick List อ่านประวัติจากตาราง `Nexus.PickListPrintLogs` ใน CHR-Nexus
- **StorePC = อ่านอย่างเดียว** คลัง STORE-PC แสดงข้อมูลสดจากฐาน StorePC (`Nexus.vw_StorePcLive`) แก้ / สแกน / Import ไม่ได้
- รูปสินค้า / ไฟล์ Excel (PR / RPA / Forecast) อยู่ที่ `storage/` ของโปรเจค (ไม่ขึ้น GitHub)
  รูปที่ไม่มีใน `storage/` อ่านจากโฟลเดอร์รูปเดิมของ WPF แบบอ่านอย่างเดียว (`Storage:ImageFallback`) — อัปโหลดรูปจากเว็บเขียนลง `storage/` เสมอ
  ไฟล์ Excel ของ EXCEL SETUP อัปโหลดจากหน้า User Management → ⚙ SETUP → EXCEL SETUP → UPLOAD
- **เขียน Excel ที่ Path ตรงๆ เหมือน WPF:** ใส่โฟลเดอร์ที่อนุญาตใน `Storage:DirectExcelRoots` (user-secrets / appsettings.Local.json)
  Path ใน EXCEL SETUP ที่อยู่ใต้โฟลเดอร์เหล่านี้จะถูกเขียนตรงที่ไฟล์นั้น นอกนั้นยังอยู่ใน `storage/excel`
  ⚠️ ถ้าใส่โฟลเดอร์ของบอท RPA จริง ข้อมูลทดสอบจะไปถึงบอทด้วย — ช่วงทดสอบให้ใช้โฟลเดอร์สำเนา
- ไฟล์ Export / Template สร้างในโฟลเดอร์ชั่วคราวของ Server แล้วดาวน์โหลดผ่าน Browser

## Database

- **สร้างฐาน `CHR-Nexus`**: เปิด `database/nexus/01_Create_CHR-Nexus.sql` ใน SSMS (Login sysadmin บน .56) แล้ว Execute ครั้งเดียว
  1. `BACKUP DATABASE [CIMS] ... WITH COPY_ONLY` (อ่าน CIMS อย่างเดียว ไม่กระทบระบบที่ใช้งาน / ลำดับ Backup ปกติ)
  2. `RESTORE` เป็น `[CHR-Nexus]` → ได้ข้อมูล + การตั้งค่าทั้งหมดของ CIMS ณ เวลาที่รัน
     (คลัง, Store Max-Min, Multi-Scanner, Barcode Format, Product Control, PR / Excel Setup / RPA Layout, สูตร Max-Min, วันทำงาน, Users / Permission)
  3. เปลี่ยน schema `CIMS` → `Nexus` (ตาราง / View / Procedure / Function / Trigger)
- `database/legacy/` = Script อัพเดทฐานข้อมูลของ CIMS เดิม (ชื่อ schema `CIMS`) เก็บไว้เป็นประวัติ — ฐาน CHR-Nexus สร้างจาก CIMS ที่อัพเดทครบแล้ว
- ฐาน `CHR-Synchron` (ชื่อเดิมของโปรเจคนี้) ไม่ใช้แล้ว — ลบได้เมื่อ CHR-Nexus ใช้งานได้ (ขั้นที่ 4 ในไฟล์ Script)

## โลโก้ / Shortcut บน Desktop

- โลโก้ระบบ: `frontend/src/app/favicon.ico`, `icon.png`, `apple-icon.png`, `frontend/public/icons/app-192.png`, `app-512.png`, `logo.png`
- **Windows**: ดับเบิลคลิก `scripts/create-shortcut.cmd` แล้วใส่ Link ของระบบ → ได้ Shortcut "CHR-Nexus" พร้อมโลโก้บน Desktop
  หรือเปิดระบบใน Chrome / Edge → เมนู ⋮ → Cast, save and share → **Install page as app / Create shortcut** (ใช้โลโก้จาก Manifest)
- **Mac**: Safari → File → **Add to Dock** / Chrome → Install (ใช้โลโก้ `apple-icon.png`)

## สถานะการย้ายหน้าจอ

| หน้า | สถานะ |
|---|---|
| Login / สิทธิ์ (Level + Permissions เดิม) / Sidebar / Activity Log การเปิดหน้า | ✅ |
| **Dashboard** — การ์ด 4 ใบแยกคลัง (อัพเดททุก 3 วินาที) + Order ลูกค้าเดือนนี้ + Forecast / Order / Delivery ทั้งปี | ✅ |
| **Store (Max-Min)** — การ์ดคลัง / ตาราง / ตั้งค่าคลัง / Barcode Formats / Import-Export | ✅ |
| **Multi-Scanner** — IN / OUT / RETURN / REMAINDER / TEST, หลายคลัง + AUTO + ★, EMPLOYEE ID / DEPARTMENT, ทะเบียน Coil, DEDUCTED / NOT DEDUCTED (APPROVE), ADJUST SCAN, DISPLAY, HISTORY + EXPORT + **EXPORT RPA** | ✅ |
| **Layout 3D** (Stock Material) — ผังคลัง 3D: กดโซน = ซูมดู Rack / กด Coil = ข้อมูล + รูป · สถานะจากการสแกน LAYOUT ที่ Multi-Scanner (อ่านอย่างเดียว) · แก้ผังที่ `frontend/src/app/(app)/cims/layout-3d/plan.ts` · Index เสริม `database/nexus/39_Layout_3D_Index.sql` | 🧪 รอทดสอบกับฐานจริง |
| **Inventory Registration** — ลงทะเบียน / แก้ไข / Import / QR / Admin | ✅ |
| **Pick List** | ✅ |
| **Max-Min Calculator** — สูตร (FORMULAS) / AUTO CALC ต่อคลัง / MAX-MIN (DAYS) ต่อสินค้า / RESET / วันทำงานลูกค้า (ปฏิทิน 12 เดือน) / Template / IMPORT SET MAX MIN / IMPORT FORECAST & ORDER / CALCULATE NOW | ✅ |
| **Forecast / Order / Delivery** — กราฟทั้งปี + TOP 5 / ตารางตามเดือน / Import (คำนวณ AUTO หรือ IMPORT อย่างเดียว) / Template / Export | ✅ |
| **PR Management** | ✅ |
| **Activity Log** — ค้นหา / กรอง / Export | ✅ |
| **User Management** — การ์ดผู้ใช้ / เพิ่ม-แก้-ลบ / 🔑 PERMISSION + คลังสแกน / ALERT CONTACT / Import-Template / ⚙ SETUP (PR SETTINGS, EXCEL SETUP PR + RPA, DEPARTMENTS) | ✅ |

ทุกหน้าอัพเดทแบบเรียลไทม์ (ตรวจการเปลี่ยนแปลงในฐานข้อมูลเป็นรอบ ๆ แบบโปรแกรมเดิม) และโหลดตารางทีละช่วงตอนเลื่อน เพื่อไม่ให้หน้าค้าง

## License

Copyright © 2026 Non-Pongpakorn Urang. All Rights Reserved.
