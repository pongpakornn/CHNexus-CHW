# -*- coding: utf-8 -*-
# 07_backfill_missing_history.py
# นนท์ขอ: "ดึงข้อมูล OEE ทั้งหมดมา" - ประวัติ OEE เก่าที่ CHR-OEE ยังไม่มี (05_backfill เอาแค่ 2 ปีล่าสุดตามวันที่)
# ทำอะไร: ทุกตารางต้นทางที่มี INDEX_NO เดินเป็นช่วงละ 5,000 ตั้งแต่ MIN ถึง watermark (dbo.SyncState.LastIndexNo,
#   ไม่มีใช้ MAX ปลายทาง) แล้ว INSERT เฉพาะแถวที่ปลายทางยังไม่มี (ไม่ UPDATE/DELETE/TRUNCATE) ; เกิน watermark เป็นของ poller
#   ต้นทาง FiSMaC = SELECT อย่างเดียว 1 connection หน่วง ~0.3 วิ/ช่วง ; รันซ้ำได้ (ข้ามที่มีแล้ว) ; 1 transaction ต่อช่วง
# วิธีรัน (ค่าเริ่มต้น = DRY RUN แค่นับแถวที่ขาด):
#   py -3 07_backfill_missing_history.py                      # dry run ทุกตาราง
#   py -3 07_backfill_missing_history.py --table lt_data      # dry run ตารางเดียว
#   py -3 07_backfill_missing_history.py --commit [--table X] # ลงข้อมูลจริง
# Connection string อ่านจาก dotnet user-secrets (OeeSource / OeeDest) ไม่พิมพ์ออกจอ
import json, subprocess, re, sys, os, time, argparse
import pymysql, pyodbc

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
CHUNK = 5000
SKIP = {"image_map", "sys_status"}  # maps/sys: complete, not ours

ap = argparse.ArgumentParser()
ap.add_argument("--commit", action="store_true")
ap.add_argument("--table")
a = ap.parse_args()

def kv(cs): return {x.strip().lower(): y for x, y in (p.split("=", 1) for p in cs.split(";") if "=" in p)}
out = subprocess.run(["dotnet", "user-secrets", "list", "--json"], cwd=os.path.join(ROOT, "backend", "CHR.Nexus.Api"),
                     capture_output=True, text=True, shell=True).stdout
sec = json.loads(re.search(r"\{.*\}", out, re.S).group(0))
S = kv(sec["ConnectionStrings:OeeSource"]); D = kv(sec["ConnectionStrings:OeeDest"])

def src_conn():
    return pymysql.connect(host=S.get("server") or S.get("host"), port=int(S.get("port", 3306)),
        user=S.get("user id") or S.get("uid") or S.get("user"), password=S.get("password") or S.get("pwd"),
        database=S.get("database"), charset="utf8mb4", connect_timeout=10, read_timeout=120)
src = src_conn()
dst = pyodbc.connect("DRIVER={ODBC Driver 17 for SQL Server};SERVER=%s;DATABASE=%s;UID=%s;PWD=%s;TrustServerCertificate=yes;Encrypt=no"
    % (D.get("server") or D.get("data source"), D.get("database") or D.get("initial catalog"),
       D.get("user id") or D.get("uid"), D.get("password") or D.get("pwd")), timeout=30)
dst.autocommit = False

def conv(v):  # same as 05_backfill: BIT bytes -> int
    if isinstance(v, (bytes, bytearray)):
        return int.from_bytes(v, "little") if len(v) <= 1 else bytes(v)
    return v

def sq(sql, args=()):
    global src
    for i in range(3):  # retry w/ reconnect on network error
        try:
            c = src.cursor(); c.execute(sql, args); return c.fetchall()
        except (pymysql.err.OperationalError, pymysql.err.InterfaceError):
            if i == 2: raise
            time.sleep(5 * (i + 1))
            try: src = src_conn()
            except Exception: pass

dc = dst.cursor()
sstate = {r[0].lower(): r[1] for r in dc.execute("SELECT TableName,LastIndexNo FROM dbo.SyncState").fetchall()}
tables = [r[0] for r in sq("SELECT TABLE_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='INDEX_NO' ORDER BY 1")
          if r[0] not in SKIP and (not a.table or r[0].lower() == a.table.lower())]
print("MODE:", "COMMIT" if a.commit else "DRY RUN", "| tables:", len(tables))
print("%-20s %10s %10s %10s %10s %10s %9s" % ("table", "src", "dst_before", "missing", "inserted", "dst_after", "secs"))
tot_m = tot_i = 0
for t in tables:
    t0 = time.time()
    dnames = [r[0] for r in dc.execute("SELECT name FROM sys.columns WHERE object_id=OBJECT_ID(?) AND name<>'SyncedAt' ORDER BY column_id", "dbo." + t).fetchall()]
    if not dnames: print("%-20s NOT IN DEST, skipped" % t); continue
    scols = {r[0].lower(): r[0] for r in sq("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s", (t,))}
    if any(n.lower() not in scols for n in dnames): print("%-20s column mismatch, skipped: %s" % (t, [n for n in dnames if n.lower() not in scols])); continue
    sel = ",".join("`%s`" % scols[n.lower()] for n in dnames)
    ins = "INSERT INTO dbo.[%s] (%s) VALUES (%s)" % (t, ",".join("[%s]" % n for n in dnames), ",".join("?" * len(dnames)))
    srows = sq("SELECT COUNT(*),MIN(INDEX_NO) FROM `%s`" % t)[0]
    before = dc.execute("SELECT COUNT(*),MAX(INDEX_NO) FROM dbo.[%s]" % t).fetchone()
    wm = sstate.get(t.lower()) or before[1]
    miss = ins_n = 0
    if srows[0] and wm is not None:
        lo = srows[1]
        while lo <= wm:
            hi = min(lo + CHUNK - 1, wm)
            have = {r[0] for r in dc.execute("SELECT INDEX_NO FROM dbo.[%s] WHERE INDEX_NO BETWEEN ? AND ?" % t, lo, hi).fetchall()}
            if not a.commit:
                ids = [r[0] for r in sq("SELECT INDEX_NO FROM `%s` WHERE INDEX_NO BETWEEN %%s AND %%s" % t, (lo, hi))]
                miss += sum(1 for i in ids if i not in have)
            else:
                rows = sq("SELECT %s FROM `%s` WHERE INDEX_NO BETWEEN %%s AND %%s" % (sel, t), (lo, hi))
                ix = dnames.index(next(n for n in dnames if n.upper() == "INDEX_NO"))
                data = [tuple(conv(v) for v in r) for r in rows if r[ix] not in have]
                miss += len(data)
                if data:
                    try:
                        dc.fast_executemany = True; dc.executemany(ins, data); dst.commit(); ins_n += len(data)
                    except Exception:
                        dst.rollback(); raise
            lo = hi + 1
            time.sleep(0.3)
    after = dc.execute("SELECT COUNT(*) FROM dbo.[%s]" % t).fetchone()[0]
    tot_m += miss; tot_i += ins_n
    print("%-20s %10s %10s %10s %10s %10s %9.1f" % (t, srows[0], before[0], miss, ins_n, after, time.time() - t0)); sys.stdout.flush()
print("TOTAL missing=%d inserted=%d" % (tot_m, tot_i))
