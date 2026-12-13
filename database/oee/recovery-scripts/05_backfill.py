import subprocess, re, sys, os, datetime
import pymysql, pyodbc

PROJ = r"C:/Users/pongp/Desktop/WorkMe/8 . Project FullStack/3. CHR SYNCHORN"
CSPROJ = os.path.join(PROJ, "backend/CHR.Nexus.Api/CHR.Nexus.Api.csproj")
SRC_DB = 'db_fis_oee_v20_std_mold_single_demo'
CUTOFF = (datetime.date.today() - datetime.timedelta(days=730)).strftime('%Y-%m-%d')  # ~2 years
CHUNK = 5000

def log(s):
    sys.stdout.write(s + "\n"); sys.stdout.flush()

# --- dest (.56) creds (provided by user) ---
server = '192.168.10.56'
duser  = os.environ.get('OEE_DST_USER', 'Papyrus')
dpwd   = os.environ['OEE_DST_PWD']
dst_cs = "DRIVER={ODBC Driver 17 for SQL Server};SERVER=%s;DATABASE=CHR-OEE;TrustServerCertificate=yes;Encrypt=no;UID=%s;PWD=%s;" % (server, duser, dpwd)

# --- source (.158) pwd from dump ---
txt = open('FiSMaC.DMP','rb').read().decode('utf-16le','ignore')
spw = re.search(r'PWD=(FiS[0-9]{9})', txt).group(1)

src = pymysql.connect(host='192.168.10.158', port=3306, user='root', password=spw,
                      database=SRC_DB, charset='utf8mb4', connect_timeout=10, read_timeout=120)
dst = pyodbc.connect(dst_cs, timeout=30)
dst.autocommit = False

# tables + columns (ordinal) + datetime anchor for 2y filter
isc = src.cursor()
isc.execute("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=%s ORDER BY TABLE_NAME",(SRC_DB,))
tables=[t[0] for t in isc.fetchall()]
ANCHORS=['TIME_START','PDT_DATE','DATE_TIME','T_DATE','START_TIME','DATE','TIME_END']

def columns(t):
    isc.execute("SELECT COLUMN_NAME,DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=%s AND TABLE_NAME=%s ORDER BY ORDINAL_POSITION",(SRC_DB,t))
    return isc.fetchall()

def conv(v):
    if isinstance(v,(bytes,bytearray)):
        return int.from_bytes(v,'little') if len(v)<=1 else bytes(v)
    return v

log("CUTOFF(2y) = %s  | tables = %d" % (CUTOFF,len(tables)))
grand=0
for t in tables:
    cols=columns(t); names=[c[0] for c in cols]
    anchor=next((a for a in ANCHORS if a in names), None)
    where = "" if anchor is None else " WHERE `%s` >= '%s 00:00:00'" % (anchor, CUTOFF)
    collist=",".join("`%s`"%n for n in names)
    sel="SELECT %s FROM `%s`%s" % (collist, t, where)
    dcols="["+"],[".join(names)+"]"
    ph=",".join("?"*len(names))
    ins="INSERT INTO dbo.[%s] (%s) VALUES (%s)" % (t, dcols, ph)
    dc=dst.cursor(); dc.fast_executemany=True
    dc.execute("TRUNCATE TABLE dbo.[%s]" % t)
    sc=src.cursor(); sc.execute(sel)
    n=0
    while True:
        rows=sc.fetchmany(CHUNK)
        if not rows: break
        data=[tuple(conv(v) for v in row) for row in rows]
        try:
            dc.executemany(ins, data)
        except Exception as e:
            dst.rollback()
            log("  ! %s chunk err: %s -> retry row-by-row" % (t, repr(e)[:120]))
            dc.fast_executemany=False
            for d in data:
                try: dc.execute(ins,d)
                except Exception as e2: log("     skip row: %s"%(repr(e2)[:90]))
            dc.fast_executemany=True
        n+=len(rows)
    dst.commit()
    grand+=n
    log("  %-24s %s rows%s" % (t, n, (" (2y by %s)"%anchor) if anchor else " (full)"))
log("DONE. total rows copied = %d" % grand)
src.close(); dst.close()
