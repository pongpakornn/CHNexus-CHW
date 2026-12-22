import re, sys, json
try:
    import pymysql
except Exception as e:
    print("NO_PYMYSQL:", e); sys.exit(2)

# password from the dump (do not print it)
data = open('FiSMaC.DMP','rb').read()
txt = data.decode('utf-16le','ignore')
m = re.search(r'PWD=(FiS[0-9]{9})', txt)
if not m:
    print("NO_PWD_FOUND"); sys.exit(3)
pw = m.group(1)

HOST='192.168.10.158'; DB='db_fis_oee_v20_std_mold_single_demo'
try:
    cn = pymysql.connect(host=HOST, port=3306, user='root', password=pw, database=DB,
                         connect_timeout=8, read_timeout=20, charset='utf8mb4')
except Exception as e:
    print("CONNECT_FAIL:", repr(e)); sys.exit(4)

def q(sql, args=None):
    c=cn.cursor(); c.execute(sql,args); return c.fetchall()

out=[]
def u(s): out.append(s)

tables=[r[0] for r in q("SHOW TABLES")]
u("CONNECTED OK. tables=%d"%len(tables))
u("")
summary={}
for t in tables:
    try:
        n=q("SELECT COUNT(*) FROM `%s`"%t)[0][0]
    except Exception as e:
        n=-1
    summary[t]=n
# print table list with counts
u("=== TABLES (rowcount) ===")
for t in sorted(tables):
    u("  %-26s %s"%(t, summary[t]))

key=['STATUS_DATA','ACTUAL_HR_DATA','SYS_SCI','STOP_MAP','SYS_TCP','PART_MAP','OP_MAP','NG_MAP',
     'SHIFT_OEE_ALL_DATA','STOP_BY_DAY_DATA','UNC_DATA','SYS_STATUS','SYS_CLIENT']
# normalize case
low={t.lower():t for t in tables}
full={}
for t in sorted(tables):
    cols=q("DESCRIBE `%s`"%t)
    full[t]=[{'field':c[0],'type':c[1],'null':c[2],'key':c[3],'default':c[4],'extra':c[5]} for c in cols]

u("")
u("=== COLUMNS (key tables) ===")
for want in key:
    t=low.get(want.lower())
    if not t: continue
    u("-- %s  (rows=%s)"%(t, summary.get(t)))
    for c in full[t]:
        u("     %-20s %-16s %s %s"%(c['field'], c['type'], c['key'], c['extra']))

# date range + sample for STATUS_DATA / ACTUAL_HR_DATA
for want in ['STATUS_DATA','ACTUAL_HR_DATA']:
    t=low.get(want.lower())
    if not t: continue
    cols=[c['field'] for c in full[t]]
    tcol=None
    for cand in ['TIME_START','DATE_TIME','DATETIME','DATE','TIME','CREATE_TIME','T_DATE']:
        if cand in cols: tcol=cand; break
    u("")
    u("-- %s sample (first 3 rows) cols=%s"%(t, ','.join(cols)))
    try:
        for r in q("SELECT * FROM `%s` LIMIT 3"%t):
            u("     "+repr(r)[:300])
        if tcol:
            mn,mx=q("SELECT MIN(`%s`),MAX(`%s`) FROM `%s`"%(tcol,tcol,t))[0]
            u("     range(%s): %s .. %s"%(tcol,mn,mx))
    except Exception as e:
        u("     sample err: %r"%e)

cn.close()
# write full schema json + readable
open('schema_full.json','w',encoding='utf-8').write(json.dumps({'counts':summary,'cols':full},default=str,ensure_ascii=False,indent=1))
sys.stdout.buffer.write(('\n'.join(out)).encode('utf-8','replace')+b'\n')
sys.stdout.buffer.write(b'\n(full schema -> schema_full.json)\n')
