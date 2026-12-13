# -*- coding: utf-8 -*-
# 06 — verify: count ทุกตาราง + ช่วงวันที่ บน SQL Server CHR-OEE (.56)
# ตั้ง env OEE_DST_PWD ก่อนรัน (รหัส login ปลายทาง)
import os, pyodbc
cs = "DRIVER={ODBC Driver 17 for SQL Server};SERVER=192.168.10.56;DATABASE=CHR-OEE;TrustServerCertificate=yes;Encrypt=no;UID=Papyrus;PWD=%s;" % os.environ["OEE_DST_PWD"]
c = pyodbc.connect(cs, timeout=10).cursor()
tbls=[r[0] for r in c.execute("SELECT name FROM sys.tables ORDER BY name").fetchall()]
tot=0
for t in tbls:
    n=c.execute("SELECT COUNT(*) FROM dbo.[%s]"%t).fetchval(); tot+=n
    print("  %-22s %d" % (t,n))
print("TOTAL = %d rows across %d tables" % (tot,len(tbls)))
