import re, sys
import pymysql

txt = open('FiSMaC.DMP','rb').read().decode('utf-16le','ignore')
pw = re.search(r'PWD=(FiS[0-9]{9})', txt).group(1)
SRC_DB = 'db_fis_oee_v20_std_mold_single_demo'
cn = pymysql.connect(host='192.168.10.158', port=3306, user='root', password=pw,
                     database='information_schema', connect_timeout=8, read_timeout=30, charset='utf8mb4')
def q(sql, args=None):
    c = cn.cursor(); c.execute(sql, args); return c.fetchall()

tables = [r[0] for r in q(
    "SELECT TABLE_NAME FROM TABLES WHERE TABLE_SCHEMA=%s ORDER BY TABLE_NAME", (SRC_DB,))]

def map_type(dt, cmaxlen, nprec, nscale):
    dt = dt.lower()
    if dt in ('int','mediumint','integer'): return 'INT'
    if dt == 'bigint': return 'BIGINT'
    if dt == 'smallint': return 'SMALLINT'
    if dt == 'tinyint': return 'TINYINT'
    if dt == 'bit': return 'BIT'
    if dt in ('varchar',): return 'NVARCHAR(%d)' % (cmaxlen if cmaxlen and cmaxlen>0 else 255)
    if dt in ('char',): return 'NCHAR(%d)' % (cmaxlen if cmaxlen and cmaxlen>0 else 1)
    if dt in ('text','tinytext','mediumtext','longtext'): return 'NVARCHAR(MAX)'
    if dt in ('timestamp','datetime'): return 'DATETIME2(0)'
    if dt == 'date': return 'DATE'
    if dt == 'time': return 'TIME'
    if dt == 'year': return 'SMALLINT'
    if dt in ('float',): return 'REAL'
    if dt in ('double','double precision'): return 'FLOAT'
    if dt in ('decimal','numeric'): return 'DECIMAL(%d,%d)' % (nprec or 18, nscale or 0)
    if dt in ('blob','tinyblob','mediumblob','longblob','binary','varbinary'): return 'VARBINARY(MAX)'
    if dt in ('enum','set'): return 'NVARCHAR(255)'
    return 'NVARCHAR(255)'

out = []
out.append("/* ============================================================")
out.append("   CHR-OEE  schema (mirror ของ G'TEK FiSMaC MySQL db_fis_oee_v20_std_mold_single_demo)")
out.append("   add-only: สร้าง database + ตารางเปล่าทั้ง %d ตาราง (ไม่มีข้อมูล, ไว้ backfill ทีหลัง)" % len(tables))
out.append("   type map: MySQL -> SQL Server; varchar/char/text -> N* (รองรับไทย); timestamp/datetime -> DATETIME2(0); bit(1) -> BIT")
out.append("   ไม่มี IDENTITY (mirror ค่า INDEX_NO จากต้นทางตรงๆ). เพิ่มคอลัมน์ SyncedAt ไว้ track การ sync")
out.append("   ============================================================ */")
out.append("IF DB_ID('CHR-OEE') IS NULL CREATE DATABASE [CHR-OEE];")
out.append("GO")
out.append("USE [CHR-OEE];")
out.append("GO")
out.append("")

summary = []
for t in tables:
    cols = q("""SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, NUMERIC_PRECISION,
                       NUMERIC_SCALE, IS_NULLABLE, COLUMN_KEY, ORDINAL_POSITION
                FROM COLUMNS WHERE TABLE_SCHEMA=%s AND TABLE_NAME=%s ORDER BY ORDINAL_POSITION""",
             (SRC_DB, t))
    pk = [c[0] for c in cols if c[6] == 'PRI']
    lines = []
    for name, dt, cml, npr, nsc, nullable, key, pos in cols:
        sqltype = map_type(dt, cml, npr, nsc)
        null = 'NULL' if nullable == 'YES' else 'NOT NULL'
        # PK cols must be NOT NULL in SQL Server
        if name in pk: null = 'NOT NULL'
        lines.append("    [%s] %s %s" % (name, sqltype, null))
    lines.append("    [SyncedAt] DATETIME2(0) NOT NULL CONSTRAINT [DF_%s_SyncedAt] DEFAULT (SYSUTCDATETIME())" % t)
    body = ",\n".join(lines)
    out.append("IF OBJECT_ID('dbo.[%s]','U') IS NULL" % t)
    out.append("CREATE TABLE dbo.[%s] (" % t)
    out.append(body)
    if pk:
        out.append("    , CONSTRAINT [PK_%s] PRIMARY KEY (%s)" % (t, ", ".join("[%s]" % p for p in pk)))
    out.append(");")
    out.append("GO")
    out.append("")
    summary.append((t, len(cols), ",".join(pk) if pk else "(none)"))

cn.close()
open('01_CHR-OEE_schema.sql','w',encoding='utf-8').write("\n".join(out))

s = []
s.append("tables: %d  -> database/oee/01_CHR-OEE_schema.sql" % len(tables))
for t, nc, pk in summary:
    s.append("  %-24s cols=%-3d pk=%s" % (t, nc, pk))
sys.stdout.buffer.write("\n".join(s).encode("utf-8","replace") + b"\n")
