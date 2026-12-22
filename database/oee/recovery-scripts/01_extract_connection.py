# -*- coding: utf-8 -*-
# ============================================================
# 01 — ตัวเจาะรหัส (credential recovery) จาก memory dump
# ------------------------------------------------------------
# ใช้เมื่อ: โปรแกรม vendor ยังรันได้ แต่ไม่รู้รหัส DB / config ถูกล็อก
# หลักการ: ตอนรัน โปรแกรมต้องถือ connection string (มีรหัส) ไว้ใน RAM
#          -> dump RAM ออกมาแล้วงมหา string นั้น
# วิธีได้ dump: Task Manager -> คลิกขวาโปรเซส (เช่น FiSMaC.exe) -> Create dump file
# รัน:  py 01_extract_connection.py  <path\to\app.DMP>
# ผล:  โชว์ connection แบบ "ปิดรหัส" บนจอ + เขียนตัวเต็มลง recovered_conn.txt
#      !! recovered_conn.txt = ความลับ: ย้ายรหัสเข้า dotnet user-secrets แล้ว "ลบ" ไฟล์นี้ + dump ทิ้ง
# เงื่อนไข: ใช้กับระบบที่เราเป็นเจ้าของ/ดูแลเท่านั้น
# ============================================================
import sys, re

dump = sys.argv[1] if len(sys.argv) > 1 else 'FiSMaC.DMP'
txt = open(dump, 'rb').read().decode('utf-16le', 'ignore')   # string ใน RAM ของ VB6/Windows มักเป็น UTF-16LE

patterns = [
    r'DRIVER=\{[^}]+\}[^\x00]*?OPTION=\d+',                                   # ODBC connection string
    r'(?:SERVER|Server|Data Source)=[^\x00;]+;[^\x00]*?(?:PWD|Password)=[^\x00;]+;?',  # ADO.NET / ADO
]
found = []
for p in patterns:
    for m in re.finditer(p, txt):
        s = m.group(0).strip()
        if s not in found:
            found.append(s)

if not found:
    print('ไม่พบ connection string — ลอง dump ใหม่ตอนโปรแกรม "กำลังต่อ DB" อยู่ หรือปรับ pattern ให้ตรง driver')
    sys.exit(1)

def mask(s):
    return re.sub(r'((?:PWD|Password)=)([^;]+)', lambda m: m.group(1) + '*' * len(m.group(2)), s, flags=re.I)

print('พบ %d connection:' % len(found))
for s in found:
    print('  ' + mask(s))
open('recovered_conn.txt', 'w', encoding='utf-8').write('\n'.join(found) + '\n')
print('\n>> เขียนตัวเต็ม (มีรหัส) ลง recovered_conn.txt')
print('>> ย้ายรหัสเข้า user-secrets แล้วลบ recovered_conn.txt + ไฟล์ dump ทิ้งทันที')
