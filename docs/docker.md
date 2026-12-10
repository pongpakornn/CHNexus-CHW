# Docker — ทดสอบบนเครื่อง dev (192.168.5.94) แล้วย้ายขึ้น server ทีหลัง

## ภาพรวมเครื่องและ phase
- เครื่อง dev = 192.168.5.94 (ไม่มี pm2, ไม่มี SQL Server) — รัน Docker ที่นี่
- 192.168.10.56 = server production: pm2 web 3003 / api 5004 และ SQL Server (CHR-Nexus, CHR-Nexus-Test ฯลฯ)
- Phase 1 = รัน Docker บนเครื่อง dev ต่อฐาน `CHR-Nexus-Test` บน .56 ผ่าน LAN · พอร์ต web 3200 / api 5280 (ไม่ชน pm2 production 3003/5004 และ test instance 3100/5180)
- Phase 2 = ติดตั้งที่บริษัทอื่น: ฐานข้อมูลของเขาเอง, volume `chr_data` ของเขาเอง, ไม่มี share

## 1. Docker ป้องกันอะไร / ไม่ป้องกันอะไร
- ป้องกัน: server ปลายทางไม่ได้ `.git`, ไฟล์ `.cs`/`.tsx`, `appsettings.*.Local.json` หรือซอร์สใน `node_modules` — ส่งไปเป็น image (`docker save` / `docker load`) เท่านั้น
- ไม่ป้องกัน: DLL ของ .NET ถอดกลับเป็นโค้ดเกือบเหมือนต้นฉบับได้ (ILSpy), JS ของ Next.js แค่ minify ยังอ่านได้ และผู้ที่มีสิทธิ์ admin/docker ใช้ `docker cp` หรือ `docker inspect` ดึงข้อมูลออกได้ — การป้องกันจริงคือ "ใครเป็น admin บน server"

## 2. ติดตั้ง Docker Desktop (ครั้งเดียว)
1. ติดตั้ง Docker Desktop for Windows แบบ per-user และเลือก "Use WSL 2 based engine"
2. ถ้าขึ้นว่าไม่มี "Virtual Machine Platform" ให้เปิด PowerShell แบบ Administrator แล้วรัน `wsl --install` จากนั้นรีบูตเครื่อง
3. เปิด Docker Desktop จนสถานะเป็น Running
4. ตรวจ: `docker version` และ `docker compose version`
5. ต้องเป็น Linux containers (ค่าเริ่มต้น) ไม่ใช่ Windows containers

## 3. เตรียม SQL Server
- เปิด TCP/IP พอร์ต 1433 (static port) และให้ Windows Firewall บน .56 อนุญาต 1433 จากเครื่อง dev
- ใช้ `Server=192.168.10.56,1433` ใน connection string (ใช้ IP ตรงๆ ไม่พึ่ง `host.docker.internal` ซึ่งมีเฉพาะ Docker Desktop)
- login `chrnexus_test_app` ต้องมีสิทธิ์ใน `CHR-Nexus-Test` และ `StorePC-Test`

## 4. ตั้งค่า .env
```powershell
Copy-Item .env.example .env
notepad .env
```
- `CONNECTIONSTRINGS_MAIN` ต้องอยู่ในบรรทัดเดียว (ห้ามขึ้นบรรทัดใหม่กลางสตริง)
- `JWT_KEY` สุ่มใหม่ ยาว 32 ตัวขึ้นไป ห้ามซ้ำกับ production หรือ instance 3100
- ถ้ารหัสผ่านมีเครื่องหมาย `$` ให้เขียนเป็น `$$`
- `CORS_ORIGIN_0` / `CORS_ORIGIN_1` คือ URL ที่ผู้ใช้เปิดเว็บ (ค่าเริ่มต้น `http://localhost:3200` และ `http://192.168.5.94:3200`)
- `.env` ถูก ignore โดย `.gitignore` (`.env*` ยกเว้น `.env.example`) ห้าม commit

## 5. สร้างและรัน
```powershell
docker compose up -d --build
docker compose ps
```
- ไม่มี SMB share: ทุกไฟล์ที่ api อ่าน/เขียน (รูปสินค้า `/data/images`, แชท, ลายเซ็น, storage) อยู่ใน volume `chr_data` ที่ mount เป็น `/data` (เขียนได้) ไม่ปนกับ production
- รูป fallback (Stock/Legacy/StorePc) ปิดไว้ด้วยค่าว่าง
- web ใช้ network ร่วมกับ api (`network_mode: "service:api"`) เพื่อให้ api เห็น proxy ของ Next เป็น loopback แล้วเชื่อ `X-Forwarded-For` เหมือน pm2 — พอร์ต 3200 จึงประกาศที่ service `api`
- พอร์ต api เปิดเฉพาะ `127.0.0.1:5280` (เช็ก health จากเครื่องนี้เท่านั้น) · ผู้ใช้และเครื่องสแกนเข้าทาง web `:3200` ผ่าน `/api`
- container ตั้ง `no-new-privileges` และ `cap_drop: ALL` · ยังไม่ทำ read-only rootfs (Next/ASP.NET เขียน temp)

## 6. เช็กลิสต์
- [ ] `http://127.0.0.1:5280/api/health` ตอบ 200
- [ ] เปิด `http://localhost:3200` แล้วล็อกอินได้ (cookie ชื่อ `chr_token_docker`)
- [ ] อัปโหลดรูปสินค้าใหม่ 1 รูปได้ และรูปแสดงผล (รูปเดิมจะหาย ดูข้อจำกัด)
- [ ] ออก QR PDF แล้วภาษาไทยไม่เป็นสี่เหลี่ยม
- [ ] ฐานที่ api ต่ออยู่คือ `CHR-Nexus-Test` (ดู session ใน SSMS ว่าต่อฐานนี้เท่านั้น)

## 7. Log / หยุด
```powershell
docker compose logs -f api
docker compose logs -f web
docker compose down          # หยุดและลบ container, volume chr_data ยังอยู่
docker compose down -v       # ลบ volume chr_data ด้วย (ข้อมูลแชท/ลายเซ็น/รูปที่อัปโหลดหาย)
```
ถ้าแก้ `.env` แล้วให้รัน `docker compose up -d` ใหม่

## 8. สำรอง / กู้คืน volume chr_data
ข้อมูลทั้งหมดของ api (รูป, แชท, ลายเซ็น) อยู่ใน volume นี้ — สำรองไว้ก่อน `down -v` หรือย้ายเครื่อง · ชื่อ volume จริงมี prefix เป็นชื่อโฟลเดอร์โปรเจค (ดูด้วย `docker volume ls`, ปกติ `chr-nexus_chr_data`)
```powershell
# สำรอง -> ./backup/chr_data.tar.gz (สร้างโฟลเดอร์ backup ก่อน)
docker run --rm -v chr-nexus_chr_data:/data:ro -v "${PWD}/backup:/backup" alpine tar czf /backup/chr_data.tar.gz -C /data .
# กู้คืน (หยุด api ก่อน: docker compose stop api)
docker run --rm -v chr-nexus_chr_data:/data -v "${PWD}/backup:/backup" alpine tar xzf /backup/chr_data.tar.gz -C /data
```
ไฟล์ที่กู้คืนต้องให้ user `app` (uid 1654) เขียนได้ — ถ้าไม่ได้ รัน `chown -R 1654:1654 /data` ใน container alpine ตัวเดียวกัน

## 9. Phase 2 — ติดตั้งที่บริษัทอื่น
บนเครื่อง build:
```powershell
.\scripts\docker-build-save.ps1      # ได้ dist\chr-nexus-<tag>.tar.gz และบอก IMAGE_TAG
```
คัดลอก 4 อย่างไปไว้โฟลเดอร์เดียวบนเครื่องปลายทาง: `chr-nexus-<tag>.tar.gz`, `docker-compose.server.yml`, `.env` และ `scripts\docker-load-run.ps1`
- ใน `.env` ปลายทางใส่ `IMAGE_TAG=<tag>`, `CONNECTIONSTRINGS_MAIN` ของฐานเขาเอง, `JWT_KEY` ใหม่, และ `CORS_ORIGIN_0` = URL ที่ผู้ใช้ของเขาเปิดเว็บ (บังคับ ไม่ใส่ compose ไม่ยอมรัน)
```powershell
.\docker-load-run.ps1 chr-nexus-<tag>.tar.gz
```
- ย้อนกลับ: ตั้ง `IMAGE_TAG` ใน `.env` เป็น tag เก่า แล้ว `docker compose -f docker-compose.server.yml up -d`
- tag ของ image = `<git sha>-<yyyyMMdd-HHmm>` และต่อท้าย `-dirty` ถ้ามีไฟล์ยังไม่ commit
- ปลายทางไม่มีซอร์สโค้ด ไม่มี `.git` และไม่มี `appsettings.*.Local.json` — ค่าลับมาจาก `.env` เท่านั้น
- ปลายทางใช้ volume `chr_data` ของเขาเอง (เริ่มว่าง) ไม่ต้อง mount share ใดๆ · สำรอง volume ตามหัวข้อ 8
- web image ฝัง `API_URL=http://localhost:8080` ตอน build เพราะ web ใช้ network ร่วมกับ api จึงต้องคงชื่อ service `api`
- เครื่องปลายทางแนะนำ Linux + Docker Engine · Windows Server ต้องใช้ WSL2 และตรวจก่อนว่ารองรับ Linux containers
- `docker-compose.server.yml` ยังรัน `ASPNETCORE_ENVIRONMENT=Test` อยู่ ดูหัวไฟล์ว่าถ้าจะเปลี่ยนเป็น Production ต้อง override ค่าอะไรบ้าง

## 10. ข้อจำกัดที่รู้แล้ว
- ไม่มีสคริปต์สร้างฐานข้อมูลตั้งแต่ศูนย์ — ปลายทางต้องมีฐานที่โครงสร้างพร้อมแล้ว
- `ExportPRToExcel` ฝังพาธ `\\192.168.10.3` ไว้ในโค้ด — ใช้ไม่ได้ใน container
- สินค้าเดิมใน `CHR-Nexus-Test` รูปหาย เพราะไฟล์รูปอยู่บน share ซึ่ง Docker ชุดนี้ไม่ได้ต่อ
- มี warning ว่า DataProtection keys ไม่ถูกเก็บถาวร (ยังไม่ได้แก้)
- ค่าลับใน environment ของ container มองเห็นได้ด้วย `docker inspect` สำหรับคนที่เป็น docker admin
- IP ผู้ใช้: บน Docker Desktop (Windows/Mac) พอร์ตที่เปิดออกผ่าน NAT/proxy ทำให้ container อาจเห็นทุกเครื่องใน LAN เป็น IP gateway เดียวกัน `X-Forwarded-For` จึงมี IP นั้น และ lockout/rate limit ของ LoginGuard ถูกใช้ร่วมกันทั้งระบบ · บน Linux server ที่ใช้ Docker Engine IP จริงของลูกข่ายถูกเก็บไว้ · ยังไม่ได้ตรวจทั้งสองกรณี
