# 187_OEE_Copy_To_Local.py : คัดลอกประวัติ OEE จาก CHR-OEE (.56, อ่านอย่างเดียว SELECT) -> ฐานเทส Local CHR-NEXUS OEE.* (SLICE 3)
#   ทำไม: ฐาน Local อยู่คนละ server กับ CHR-OEE -> ใช้ INSERT...SELECT ข้ามฐานแบบสคริปต์ 187 ไม่ได้ จึงดึงด้วย python แล้วเขียนทีละชุด
#   ทำอะไร: ทุกตารางใน OEE.ColumnMaps (ชื่อเดิม -> ชื่อใหม่) + SyncedAt เดิม · ทีละ 50,000 แถวตามคีย์ COMMIT ทุกชุด
#           ทำต่อได้ (เริ่มหลัง MAX(คีย์) ที่ Local มีแล้ว) · ไม่มีคีย์ (SysStatus) = คัดลอกเมื่อปลายทางว่าง · OEE.Notices = เฉพาะแถวที่ยังไม่มี
#           ไม่คัดลอก OEE.SyncStates (poller ตั้งเอง) · ไม่เขียนอะไรที่ CHR-OEE
#   รัน:   py -3 187_OEE_Copy_To_Local.py          (dry-run: แสดงจำนวนเท่านั้น)
#          py -3 187_OEE_Copy_To_Local.py --commit (คัดลอกจริง)
#   ความลับ: อ่าน ConnectionStrings:Main / Local จาก dotnet user-secrets ของ backend/CHR.Nexus.Api (ไม่พิมพ์ออกจอ)
#   ย้อนกลับ: 187_OEE_Copy_From_CHR_OEE_rollback.sql บน Local
import json, os, subprocess, sys, time
import pyodbc

API = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'backend', 'CHR.Nexus.Api')
BATCH = 50000

def connect(name, database=None):
    out = subprocess.run(['dotnet', 'user-secrets', 'list', '--json', '--project', API], capture_output=True, text=True, encoding='utf-8').stdout
    cs = json.loads(out[out.index('{'):out.rindex('}') + 1])['ConnectionStrings:' + name]
    keys = {'server': 'SERVER', 'data source': 'SERVER', 'database': 'DATABASE', 'initial catalog': 'DATABASE',
            'user id': 'UID', 'uid': 'UID', 'password': 'PWD', 'pwd': 'PWD'}
    p = {}
    for kv in cs.split(';'):
        if '=' not in kv: continue
        k, v = kv.split('=', 1); k = k.strip().lower()
        if k in keys: p[keys[k]] = v.strip()
        elif k in ('integrated security', 'trusted_connection') and v.strip().lower() in ('true', 'sspi', 'yes'): p['Trusted_Connection'] = 'yes'
    if database: p['DATABASE'] = database
    c = pyodbc.connect('DRIVER={ODBC Driver 18 for SQL Server};TrustServerCertificate=yes;' + ';'.join(f'{k}={{{v}}}' for k, v in p.items()))
    c.timeout = 0
    return c

def main(commit):
    src = connect('Main', database='CHR-OEE')   # SELECT only
    dst = connect('Local')
    if dst.execute('SELECT DB_NAME()').fetchone()[0] != 'CHR-NEXUS':
        sys.exit('Local is not CHR-NEXUS - nothing was changed')
    tables = {}
    for s, t, sc, dc, k in dst.execute('SELECT SourceTable, TableName, SourceColumn, ColumnName, IsKey FROM OEE.ColumnMaps ORDER BY SourceTable, SourceColumn'):
        e = tables.setdefault(s, {'t': t, 's': [], 'd': [], 'k': None, 'dk': None})
        e['s'].append(f'[{sc}]'); e['d'].append(f'[{dc}]')
        if k: e['k'], e['dk'] = sc, dc
    for s, e in tables.items():
        scols, dcols = ','.join(e['s'] + ['[SyncedAt]']), ','.join(e['d'] + ['[SyncedAt]'])
        ins = f"INSERT INTO OEE.[{e['t']}] ({dcols}) VALUES ({','.join('?' * (len(e['d']) + 1))})"
        n_src = src.execute(f'SELECT COUNT_BIG(*) FROM dbo.[{s}]').fetchone()[0]
        n_dst = dst.execute(f"SELECT COUNT_BIG(*) FROM OEE.[{e['t']}]").fetchone()[0]
        copied = 0
        if commit:
            cur = dst.cursor()
            cur.fast_executemany = e['t'] != 'ImageMap'   # image columns are VARBINARY(MAX): plain executemany
            if e['k'] is None:
                if n_dst == 0:
                    rows = src.execute(f'SELECT {scols} FROM dbo.[{s}]').fetchall()
                    if rows: cur.executemany(ins, rows); dst.commit(); copied = len(rows)
            else:
                done = dst.execute(f"SELECT MAX([{e['dk']}]) FROM OEE.[{e['t']}]").fetchone()[0]
                done = -2147483649 if done is None else done
                while True:
                    rows = src.execute(f"SELECT TOP ({BATCH}) {scols} FROM dbo.[{s}] WHERE [{e['k']}] > ? ORDER BY [{e['k']}]", done).fetchall()
                    if not rows: break
                    cur.executemany(ins, rows); dst.commit()
                    copied += len(rows)
                    done = rows[-1][e['s'].index(f"[{e['k']}]")]
                    print(f"  {e['t']}: +{len(rows)} (total {copied}, key {done}) {time.strftime('%H:%M:%S')}", flush=True)
        print(f"{e['t']:16} CHR-OEE={n_src:>9} LocalBefore={n_dst:>9} copied={copied:>9} {'COMMIT' if commit else 'DRY-RUN'}", flush=True)
    # Notices: alert claims, only rows Local does not have
    have = {r[0] for r in dst.execute('SELECT NoticeKey FROM OEE.Notices')}
    rows = [r for r in src.execute('SELECT NoticeKey, Kind, MachineKey, EventStart, Title, Recipients, CreatedBy, CreatedDate FROM OEE.Notices') if r[0] not in have]
    if commit and rows:
        dst.cursor().executemany('INSERT INTO OEE.Notices (NoticeKey, Kind, MachineKey, EventStart, Title, Recipients, CreatedBy, CreatedDate) VALUES (?,?,?,?,?,?,?,?)', rows)
        dst.commit()
    print(f"{'Notices':16} to copy={len(rows)} {'COMMIT' if commit else 'DRY-RUN'}")

if __name__ == '__main__':
    main('--commit' in sys.argv)
