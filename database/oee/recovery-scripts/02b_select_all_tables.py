# -*- coding: utf-8 -*-
# 02b — ดูทุกตารางรวดเดียว (count + 5 แถวล่าสุด). อ่านอย่างเดียว.
# รหัส source อ่านจาก recovered_conn.txt (ผลจาก 01) หรือ FiSMaC.DMP
import re, sys
import pymysql
DB = "db_fis_oee_v20_std_mold_single_demo"
def src_pwd():
    try: return re.search(r"(?:PWD|Password)=([^;\\s]+)", open("recovered_conn.txt",encoding="utf-8").read(), re.I).group(1)
    except Exception: return re.search(r"PWD=(FiS[0-9]{9})", open("FiSMaC.DMP","rb").read().decode("utf-16le","ignore")).group(1)
cn = pymysql.connect(host="192.168.10.158", port=3306, user="root", password=src_pwd(),
                     database=DB, charset="utf8mb4", connect_timeout=8, read_timeout=60)
c = cn.cursor()
c.execute("SHOW TABLES"); tables=[r[0] for r in c.fetchall()]
for t in tables:
    c.execute("SELECT COUNT(*) FROM `%s`" % t); n=c.fetchone()[0]
    out = "=== %s : %d rows ===" % (t, n)
    sys.stdout.buffer.write(out.encode("utf-8","replace")+b"\n")
    c.execute("SELECT * FROM `%s` ORDER BY 1 DESC LIMIT 5" % t)
    cols=[d[0] for d in c.description]
    sys.stdout.buffer.write(("   "+" | ".join(cols)).encode("utf-8","replace")+b"\n")
    for row in c.fetchall():
        sys.stdout.buffer.write(("   "+" | ".join(str(x) for x in row)).encode("utf-8","replace")+b"\n")
cn.close()
