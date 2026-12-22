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
- ตัวแปรเสริม (ไม่ตั้งก็ใช้ค่าเริ่มต้น): `DOCKER_SUBNET` (`172.30.0.0/24`), `PROXY_IP` (`172.30.0.5`), `API_IP` (`172.30.0.6`), `WEB_IP` (`172.30.0.7`) · IP ทั้งสามต้องอยู่ใน `DOCKER_SUBNET` และนอก `ip_range` (`172.30.0.128/25`) · เปลี่ยนค่าใด ๆ แล้วต้อง `docker compose up -d` ใหม่ และ `docker compose restart proxy` (ดูข้อ 10)
- `.env` ถูก ignore โดย `.gitignore` (`.env*` ยกเว้น `.env.example`) ห้าม commit

## 5. สร้างและรัน
```powershell
docker compose up -d --build
docker compose ps
```
- ไม่มี SMB share: ทุกไฟล์ที่ api อ่าน/เขียน (รูปสินค้า `/data/images`, แชท, ลายเซ็น, storage) อยู่ใน volume `chr_data` ที่ mount เป็น `/data` (เขียนได้) ไม่ปนกับ production
- รูป fallback (Stock/Legacy/StorePc) ปิดไว้ด้วยค่าว่าง
- 3 container ใน network `app` (subnet `172.30.0.0/24`): `proxy` (nginx:1.31.11-alpine, `172.30.0.5`, พอร์ตเดียวที่เปิดออก LAN คือ `3200->8080`), `api` (`172.30.0.6`), `web` (Next, `172.30.0.7`, ไม่เปิดพอร์ตออก host) · nginx ส่ง `/api/` และ `/api/live/` ตรงไป `api:8080` ส่วนที่เหลือไป `web:3000` · api ตั้ง `Proxy__TrustedNetworks__0` = IP ของ proxy เท่านั้น จึงเชื่อ `X-Forwarded-For` จาก nginx ตัวเดียว

```
เบราว์เซอร์/สแกนเนอร์ --:3200--> proxy (nginx 172.30.0.5) --/api/*--> api (:8080)
                                  เขียนทับ X-Forwarded-For   \--หน้าเว็บ--> web (Next :3000)
                                  = IP ที่ต่อเข้ามาจริง
```
- เหตุที่ต้องมี nginx: Next 16 ไม่เติม `X-Forwarded-For` ตอน rewrite `/api` และส่ง header ของลูกข่ายต่อไปทั้งหมด ค่าที่ API อ่านเป็น IP ลูกข่าย (`ClientIp.Of`, `Infrastructure/Security.cs`) จึงปลอมได้ -> หลบ lockout/rate limit ต่อ IP หรือทำให้คนอื่นถูกล็อก · nginx ตั้ง `X-Forwarded-For` เป็น `$remote_addr` (เขียนทับ ไม่ต่อท้าย) และล้าง `X-Real-IP` · `Host` / `X-Forwarded-Host` = `$http_host` (คงพอร์ตที่เบราว์เซอร์ใช้) · `/api/*` ไม่ผ่าน Next แล้ว (frontend ไม่เรียก API ฝั่งเซิร์ฟเวอร์ มีแค่ rewrite ใน `next.config.ts`) จึงไม่มี timeout 30 วินาทีของ rewrite · config อยู่ที่ `docker/nginx/default.conf` (limit upload 64 MB เพราะ `RequestSizeLimit` สูงสุดใน backend = 60 MB, long-poll `/api/live` timeout 60 วินาที ปิด buffering)
- HTTPS ทีหลัง: ทำที่ nginx (เพิ่ม `listen 8443 ssl` + cert แล้วเปิดพอร์ต) · `X-Forwarded-Proto` ส่งต่อให้อยู่แล้ว
- เหตุที่ trust แค่ IP ของ proxy ไม่ใช่ web หรือทั้ง subnet: (1) การ forward พอร์ต `127.0.0.1:5280` จาก host เข้ามาด้วย IP gateway ของ subnet ซึ่งต้องไม่ถูกเชื่อ ไม่งั้น process บนเครื่องปลอม `X-Forwarded-For` ได้ (2) บน Linux Docker Engine host ต่อถึง IP ของ container บน bridge ได้ตรง ๆ ถ้าเชื่อ web ก็ยิง web:3000 ข้าม nginx แล้วปลอม `X-Forwarded-For` ได้ แต่ถ้าเชื่อ nginx ที่เขียนทับ header เอง ต่อให้ข้ามไปหา api หรือ web ตรง ๆ ก็ถูกมองเป็น IP ธรรมดาที่เชื่อไม่ได้
- เหตุที่ใช้ `172.30.0.0/24`: ไม่ชน LAN 192.168.x และไม่ชน pool อัตโนมัติของ Docker (172.17-172.29) · `ip_range: 172.30.0.128/25` ให้ container ที่ไม่ได้ระบุ IP ได้เฉพาะครึ่งบน ส่วน IP คงที่ของ proxy/api/web (`.5/.6/.7`) อยู่ครึ่งล่าง ไม่มีใครแย่งได้ · เปลี่ยนได้ใน `.env` ด้วย `DOCKER_SUBNET`, `PROXY_IP`, `API_IP`, `WEB_IP` (ต้องอยู่ใน DOCKER_SUBNET นอก ip_range; ถ้าเปลี่ยน subnet ให้แก้ `ip_range` ในไฟล์ compose ให้ตรงด้วย) · ไม่ตั้งก็ใช้ค่าเริ่มต้น
- เหตุที่ api/web ต้องมี IP คงที่: nginx resolve ชื่อ upstream ครั้งเดียวตอนสตาร์ต ตรวจแล้ว: ตอน api/web ย้ายจาก `.129/.130` ไป `.6/.7` nginx ตอบ 502 จนกว่าจะ `docker compose restart proxy`
- เวอร์ชัน nginx ตรึงที่ `nginx:1.31.11-alpine` ใน `docker-compose.yml`, `docker-compose.server.yml` และ `scripts/docker-build-save.ps1` (ตรึง tag ไม่ตรึง digest) · อัปเกรด: เปลี่ยนเลขเวอร์ชันทั้ง 3 ไฟล์ + `scripts/docker-load-run.ps1` (คอมเมนต์) -> `docker pull nginx:<ใหม่>-alpine` -> `nginx -t` กับ `docker/nginx/default.conf` -> build-save ใหม่ -> ส่ง tar ไปเซิร์ฟเวอร์
- เลิกใช้การแชร์ network namespace กับ api เพราะ `docker compose restart api` ทำให้ web ออกด้วย exit 127 และไม่กลับมา
- พอร์ต api เปิดเฉพาะ `127.0.0.1:5280` (เช็ก health จากเครื่องนี้เท่านั้น) · ผู้ใช้และเครื่องสแกนเข้าทาง proxy `:3200` (nginx ส่ง `/api` ตรงไป api, หน้าเว็บไป web)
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
.\scripts\docker-build-save.ps1      # ได้โฟลเดอร์ dist\chr-nexus-<tag>\ พร้อมคัดลอก และบอก IMAGE_TAG
```
คัดลอกโฟลเดอร์ `dist\chr-nexus-<tag>\` ทั้งโฟลเดอร์ไปเครื่องปลายทาง ในนั้นมีครบ: `chr-nexus-<tag>.tar.gz` (มี api, web และ nginx:1.31.11-alpine), `docker-compose.server.yml`, `docker\nginx\default.conf` (คง path สัมพัทธ์นี้), `docker-load-run.ps1`, `.env.example` และ `README-DEPLOY.txt` (5 ขั้น) · ปลายทางคัดลอก `.env.example` เป็น `.env` แล้วกรอก
- ใน `.env` ปลายทางใส่ `IMAGE_TAG=<tag>`, `CONNECTIONSTRINGS_MAIN` ของฐานเขาเอง, `JWT_KEY` ใหม่ และ **ต้องใส่ทั้ง `CORS_ORIGIN_0` และ `CORS_ORIGIN_1`** (`docker-compose.server.yml:26-27` ใช้ `:?` ขาดตัวใดตัวหนึ่ง compose ไม่ยอมรัน) · ค่าคือ URL ที่ผู้ใช้พิมพ์เปิดเว็บ เช่น `http://<server-ip>:3200` และ `http://<server-name>:3200` (มี scheme และพอร์ต ไม่มี `/` ท้าย) · ใช้ใน CORS (`Program.cs:105-106`) และเช็ก Origin ของคำขอเขียน (`Security.cs:120`, ตอนนี้แค่บันทึก log ไม่บล็อก)
- รัน DB script ใน `database\` บนฐานปลายทาง **ก่อนหรือพร้อม deploy** · ถ้าขาดจะเห็นเป็น error 400 ภาษาไทยที่ระบุชื่อสคริปต์ เช่น `/api/master/bom` -> `138_Bom_Routing.sql` (`BomController.cs:17`)
- เปิดพอร์ต 3200 ใน Windows Firewall (PowerShell แบบ admin): `New-NetFirewallRule -DisplayName "CHR-Nexus 3200" -Direction Inbound -Protocol TCP -LocalPort 3200 -Action Allow -Profile Domain,Private`
```powershell
.\docker-load-run.ps1 chr-nexus-<tag>.tar.gz   # รอจน /api/health ตอบ OK (สูงสุด 90 วิ) ไม่ผ่านจะแสดง log api 40 บรรทัดแล้ว exit 1
```
- ย้อนกลับ: ตั้ง `IMAGE_TAG` ใน `.env` เป็น tag เก่า แล้ว `docker compose -f docker-compose.server.yml up -d`
- tag ของ image = `<git sha>-<yyyyMMdd-HHmm>` และต่อท้าย `-dirty` ถ้ามีไฟล์ยังไม่ commit
- ปลายทางไม่มีซอร์สโค้ด ไม่มี `.git` และไม่มี `appsettings.*.Local.json` — ค่าลับมาจาก `.env` เท่านั้น
- ปลายทางใช้ volume `chr_data` ของเขาเอง (เริ่มว่าง) ไม่ต้อง mount share ใดๆ · สำรอง volume ตามหัวข้อ 8
- web image ฝัง `API_URL=http://api:8080` ตอน build (Docker DNS ใน network `app`) จึงต้องคงชื่อ service `api`
- เครื่องปลายทางแนะนำ Linux + Docker Engine · Windows Server ต้องใช้ WSL2 และตรวจก่อนว่ารองรับ Linux containers
- `docker-compose.server.yml:15` รัน `ASPNETCORE_ENVIRONMENT=Test` อยู่ ดูหัวไฟล์ว่าถ้าจะเปลี่ยนเป็น Production ต้อง override ค่าอะไรบ้าง · ผลของ Test บน server:
  - ไม่โหลด `appsettings.Local.json` (`Program.cs:16-17`) และโหลด `appsettings.Test.json` แทน (ค่า path `C:\CHR-Nexus-Test`, cookie `chr_token_test`, CORS `localhost:3100` — ทุกค่าถูก env ใน compose ทับแล้ว ยกเว้น `Storage:DirectExcelRoots` ที่ Test ตั้งเป็น `[]`, `appsettings.Test.json:15`)
  - ปิดการเขียน StorePC ถ้า `StorePC_DATABASE` ชี้ `StorePC` จริง (`Program.cs:46-47`, `StorePcWrite.cs:38`) · ค่าเริ่มต้น `StorePC-Test` (`docker-compose.server.yml:25`)
  - โฟลเดอร์อัปโหลดชั่วคราวชื่อ `CHR-Nexus-Upload-Test` (`AppController.cs:87,89`)
  - ไม่มีผลต่ออย่างอื่น: ไม่พบ `IsProduction`/`IsDevelopment` ใน backend (ตรวจด้วย grep)
  - เปลี่ยนเป็น Production: ตั้ง `ASPNETCORE_ENVIRONMENT: Production` ใน compose พร้อม override Storage ให้ครบตามหัวไฟล์ (ไม่งั้นใช้ path UNC `\\192.168.10.56` จาก `appsettings.json:19-29`) และ `StorePc__Database` ให้เป็นฐานจริงของปลายทาง

## 10. ข้อจำกัดที่รู้แล้ว
- สร้างฐานข้อมูลเปล่าจากศูนย์ได้ด้วย `database/install/` (โครงสร้าง ณ 2026-12-10 ต้องรันสคริปต์ชุดหลังต่อ)
- `ExportPRToExcel` ฝังพาธ `\\192.168.10.3` ไว้ในโค้ด — ใช้ไม่ได้ใน container
- สินค้าเดิมใน `CHR-Nexus-Test` รูปหาย เพราะไฟล์รูปอยู่บน share ซึ่ง Docker ชุดนี้ไม่ได้ต่อ
- มี warning ว่า DataProtection keys ไม่ถูกเก็บถาวร (ยังไม่ได้แก้)
- ค่าลับใน environment ของ container มองเห็นได้ด้วย `docker inspect` สำหรับคนที่เป็น docker admin
- IP ผู้ใช้: บน Docker Desktop (Windows/Mac) พอร์ตที่เปิดออกผ่าน NAT/proxy ทำให้ container อาจเห็นทุกเครื่องใน LAN เป็น IP gateway เดียวกัน `X-Forwarded-For` จึงมี IP นั้น และ lockout/rate limit ของ LoginGuard ถูกใช้ร่วมกันทั้งระบบ · บน Linux server ที่ใช้ Docker Engine IP จริงของลูกข่ายถูกเก็บไว้ · ยังไม่ได้ตรวจทั้งสองกรณี
- production pm2 บน .56 ยังมีปัญหา `X-Forwarded-For` ปลอมได้แบบเดิม (Next ไม่เติม/ไม่เขียนทับ) — เป็นงานแยก ชุด nginx นี้ครอบเฉพาะ Docker
- 502 หลังเปลี่ยน IP: nginx resolve `web`/`api` ครั้งเดียวตอนสตาร์ต ถ้าเปลี่ยน `API_IP` / `WEB_IP` / `PROXY_IP` หรือ subnet ให้ `docker compose up -d` แล้ว `docker compose restart proxy` · recreate api/web ปกติ (IP เดิม) ไม่ต้อง restart proxy (ตรวจแล้ว: recreate api -> 200 ผ่าน nginx) · `PROXY_IP` ต้อง `up` ใหม่ด้วย (api อ่านค่านี้ตอนสตาร์ต)

## 11. Phase 2 — install at another company (CHW)
- Step-by-step Docker install (Thai): `docs/install-chw-docker.md`
- Empty database installer, rules and dropped objects: `database/install/README.md`
- Status: installer schema is as of 2026-12-10 and needs the later scripts; try a trial install first.
