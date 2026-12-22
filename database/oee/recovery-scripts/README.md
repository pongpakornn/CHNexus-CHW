# OEE / FIS — Recovery & Mirror Scripts

ชุด script ที่ใช้ "เจาะ + ดึง" ข้อมูลระบบ **G'TEK FiSMaC (OEE)** เข้ามา mirror ใน `CHR-OEE` (SQL Server .56)
แบบ **อ่านอย่างเดียว ไม่กระทบระบบเดิม** (FIS ไม่มี MA)

> ⚠️ **ความลับ:** script เหล่านี้ **ไม่มีรหัสอยู่ข้างใน** (ดึงจาก dump / env ตอนรัน)
> - `FiSMaC.DMP`, `recovered_conn.txt` = มีรหัส → อย่าวางรวมกับ script ที่แชร์ออก และลบทิ้งหลังย้ายรหัสเข้า user-secrets
> - ใช้กับระบบที่บริษัทเป็นเจ้าของ/เราดูแลเท่านั้น · ต้นทาง SELECT ล้วน

---

## กลุ่มที่ 1 — เจาะรหัส (recover credential)
| ไฟล์ | ทำอะไร | รัน |
|---|---|---|
| **`01_extract_connection.py`** | ดึง connection string (รหัส MySQL) ออกจาก **memory dump** ของ FiSMaC.exe — โชว์แบบปิดรหัส + เขียนตัวเต็มลง `recovered_conn.txt` | `py 01_extract_connection.py FiSMaC.DMP` |

> วิธีได้ dump: Task Manager → คลิกขวา `FiSMaC.exe` → **Create dump file**

## กลุ่มที่ 2 — ส่องข้อมูลต้นทาง (read-only)
| ไฟล์ | ทำอะไร | รัน |
|---|---|---|
| **`02_select_all_tables.sql`** | คำสั่ง SQL `SELECT` **ทุกตาราง (26)** — count + 100 แถวล่าสุด เอาไปวางใน HeidiSQL / DBeaver / mysql.exe | วางใน MySQL client |
| `02b_select_all_tables.py` | รัน preview ทุกตารางรวดเดียว (count + 5 แถวล่าสุด) จาก Python | `py 02b_select_all_tables.py` |
| `03_pull_schema.py` | ดึง schema + จำนวนแถวทุกตาราง → `schema_full.json` | `py 03_pull_schema.py` |

## กลุ่มที่ 3 — สร้าง mirror + ดึงข้อมูล (เข้า .56)
| ไฟล์ | ทำอะไร | รัน |
|---|---|---|
| `04_gen_ddl.py` | แปลง schema MySQL → DDL SQL Server (`01_CHR-OEE_schema.sql`, type map + ภาษาไทย) | `py 04_gen_ddl.py` |
| `05_backfill.py` | ดึงข้อมูล **ย้อนหลัง 2 ปี** ทุกตาราง MySQL(.158) → SQL Server `CHR-OEE`(.56) | `set OEE_DST_PWD=xxx` แล้ว `py 05_backfill.py` |
| `06_verify.py` | นับแถวทุกตารางบน .56 ยืนยันว่าข้อมูลเข้าครบ | `set OEE_DST_PWD=xxx` แล้ว `py 06_verify.py` |

> สร้าง DB + ตาราง: รัน `01_CHR-OEE_schema.sql` (ผลจาก 04) บน .56 ก่อน แล้วค่อย `05_backfill.py`

---

## ลำดับใช้งานจริง (ครั้งนี้)
1. `01` เจาะรหัสจาก dump → ย้ายเข้า dotnet user-secrets (`ConnectionStrings:OeeSource`)
2. `03` ดึง schema → `04` gen DDL → รัน `01_CHR-OEE_schema.sql` บน .56 (สร้าง DB + 26 ตาราง)
3. `05` backfill 2 ปี → `06` verify
4. Realtime: poller `backend/CHR.Nexus.Api/Services/Oee/OeeSyncService.cs` (sync เองตอน API รัน)

## Connection (ตั้งก่อนรัน — ไม่ hardcode)
- **ต้นทาง (MySQL .158):** รหัสอ่านจาก `recovered_conn.txt` หรือ `FiSMaC.DMP` ในโฟลเดอร์
- **ปลายทาง (SQL Server .56, login Papyrus):** `set OEE_DST_PWD=<รหัส>` ก่อนรัน 05/06

## Dependencies
`py -3 -m pip install --user pymysql pyodbc` + ODBC Driver 17 for SQL Server

> เอกสารวิธีคิด/ขั้นตอนเต็ม: `.claude/skills/legacy-system-data-recovery/SKILL.md`
