# Build the "CHR-Nexus Database" artifact page (data dictionary).
#   1) refresh meta.json from the live DB:  run meta.sql (SELECT only) -> meta.txt, then  py -3 build.py --meta meta.txt
#   2) or just rebuild from the committed meta.json:  py -3 build.py
# Inputs: meta.json (structure, no row data) · desc/*.json (Thai descriptions per table) · guide.json · SYSTEMS below
# Output: index.html (publish it to the artifact, see README.md)
import json, sys, datetime, pathlib, re

HERE = pathlib.Path(__file__).parent
# --dir <folder>: build another database's page (e.g. oee/) with this template; the folder holds its own
# meta.json, desc/, guide.json, systems.json (rooms) and page.json (text replacements, extra css)
DATA = pathlib.Path(sys.argv[sys.argv.index("--dir") + 1]).resolve() if "--dir" in sys.argv else HERE

# key, name, Thai purpose, how it works (short), colour, icon (SVG inner, 24x24 stroke)
SYSTEMS = [
    ("STORE", "STORE (MAX-MIN)", "คลังสินค้าแบบ MAX-MIN: คลัง, สินค้าในแต่ละคลัง, Coil และยอดคงเหลือ", "Nexus.Stocks = คลัง · Nexus.PartStocks = สินค้าในคลัง (QTY / MIN / MAX) · Coils = ม้วนเหล็กของคลัง KG", "#0f766e", '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>'),
    ("SCANNER", "MULTI-SCANNER", "การสแกนรับเข้า / ส่งออก / โอนย้าย, รูปแบบบาร์โค้ด และประวัติการสแกน", "ทุกการสแกนเขียน Nexus.ScanTransactions แล้วปรับยอด PartStocks ในทรานแซกชันเดียวกัน", "#2563eb", '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 8v8M11 8v8M14 8v8M16.5 8v8"/>'),
    ("MINREPORT", "MIN REPORT", "รายงานของต่ำกว่า MIN, เหตุผล, ผู้ลงนาม และการเฝ้าดูรายวัน", "", "#b45309", '<path d="M4 20V10M10 20V4M16 20v-7"/><path d="M3 16h18" stroke-dasharray="2 2"/><path d="m19 6-2 2-2-2"/>'),
    ("PR", "PR MANAGEMENT", "ใบขอซื้อ (PR) หัวเอกสาร รายการ และค่าที่เลือกบ่อย", "", "#7c3aed", '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>'),
    ("PLANNING", "FORECAST / MAX-MIN CAL", "Forecast / Order, สูตรคำนวณ MAX-MIN และการพิมพ์ Pick List", "", "#4f46e5", '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 15h6"/>'),
    ("MASTER", "MASTER DATA", "ข้อมูลหลัก: Part, ช่องข้อมูลเพิ่มเอง, ลูกค้า, ซัพพลายเออร์, เครื่องจักร, แม่พิมพ์, Layout", "Nexus.Parts = ข้อมูล Part กลาง · PartField* = ช่องที่ ADMIN เพิ่มเองต่อคลัง · Master.* = ข้อมูลอ้างอิงของโรงงาน", "#475569", '<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6"/>'),
    ("ADMIN", "ADMIN / USERS", "ผู้ใช้, สิทธิ์, การตั้งค่า, Activity Log, แผนก และบัตรพนักงาน", "Nexus.Users และ Nexus.Permissions ใช้ร่วมกับ CIMS WPF · ทุกการเขียนข้อมูลบันทึกใน Nexus.SystemLogs", "#be123c", '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><circle cx="12" cy="11" r="2"/><path d="M12 13v3"/>'),
    ("CHAT", "CHAT / SUPPORT", "แชทระหว่างผู้ใช้ และกล่องแจ้งปัญหา / ติดต่อผู้ดูแล", "", "#0284c7", '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/>'),
    ("KANBAN", "KANBAN / MFG", "บัตร Kanban, ลำดับขั้นตอนผลิต, สถานี, การสแกนและเวลาทำงานหน้างาน", "Kanban.Orders → OrderSteps → Cards ไหลตามสถานี · Scans / WorkLogs เก็บทุกการเคลื่อนไหว", "#c2410c", '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>'),
    ("EDP", "EDP PLANNING", "แผนผลิตรายกะ (EDP): การ์ดแผน, Template, รอบเวลา, ผู้ควบคุมกะ และการแจ้งเตือน", "EDP.PlanHeaders = หัวแผนต่อวัน / กะ (SHIFT = DAY / NIGHT) · PlanCards = การ์ดงานในแผน", "#6750a4", '<circle cx="8" cy="8" r="3"/><path d="M8 3v2M8 11v2M3 8h2M11 8h2"/><rect x="12" y="12" width="9" height="9" rx="1.5"/><path d="M12 16.5h9M16.5 12v9"/>'),
    ("PCWOF", "PC / WORK ORDER FOLLOW", "ติดตาม Work Order รายเดือน: แผน, รายการ, ช่องตัวเลข, ผู้อนุมัติ และ Flow", "PC.WoPlans → WoItems → WoCells (ค่าแต่ละวัน) · WoApprovals = ลายเซ็นต่อ W/O", "#15803d", '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><path d="m10 8 4 2-4 2z"/>'),
    ("PP", "PRODUCTION PLAN", "แผนกำลังการผลิต (Capacity Workload): เครื่องจักร, แผนรายเดือน, ยอดจริงรายวัน, ใบสั่งผลิต", "", "#a21caf", '<path d="M4 6h8M7 12h10M10 18h10"/><path d="M4 4v16"/>'),
    ("PALLET", "PALLET CONTROL", "Pallet ของลูกค้า สถานะ IN / OUT / REPAIR และประวัติการสแกน", "Pallet.Pallets sync จากต้นทางทุก 5 นาที · PalletMoves = ทุกการสแกนเปลี่ยนสถานะ", "#92400e", '<rect x="6" y="4" width="12" height="8" rx="1"/><path d="M3 14h18v3H3zM5 17v3M12 17v3M19 17v3"/>'),
    ("CHEM", "CHEMICAL CONTROL", "ตรวจค่าน้ำยา: ชีต, พารามิเตอร์, ค่าที่อ่าน, การแก้ไข และ Flow ลงนาม", "", "#0d9488", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>'),
    ("MIFC", "MIFC", "แผนผัง Material & Information Flow Chart, ประวัติ และเครื่องมือ", "", "#1d4ed8", '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>'),
    ("BOM", "BOM / ROUTING", "โครงสร้างสินค้า (BOM) และขั้นตอนการผลิตของแต่ละสินค้า", "", "#9333ea", '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v10M12 12H5v5M12 12h7v5"/>'),
    ("MCS", "MCS MATERIAL & COSTING", "รายงาน MRP / ต้นทุนวัสดุของฝ่ายจัดซื้อ: ทะเบียนวัสดุ 7 กลุ่ม, FG ที่ใช้วัสดุ และค่าคงที่", "MCS.Materials = วัสดุ · MaterialUses = FG ใช้เท่าไร · Settings = ค่าคงที่ · Erp* = สำเนา ERP .10 อ่านอย่างเดียว (PO / ราคา / คงเหลือ / รับ-จ่าย) · ยอด STOCK จาก ERP หรือคลัง CHR-Nexus ตาม StockSource", "#0369a1", '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6M4 20h16"/>'),
    ("NPI", "NPI / SPTT", "ระบบติดตามความพร้อมโมเดลใหม่ (New Product Introduction): โครงการ, งาน SPTT + การอนุมัติ, Production Preparation, ชิ้นงาน, Accuracy และปัญหา", "NPI.* สร้างโดยสคริปต์ 190-192 · หัวข้อ Preparation ตั้งได้ที่ TOOLING SETUP (NPI.PrepHeadings)", "#4f46e5", '<path d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7z"/>'),
    ("OEE", "OEE / FISMAC", "ข้อมูล OEE จากเครื่อง FiSMaC (สำเนา real-time): สถานะเครื่อง, ยอดรายชั่วโมง, ผล OEE ต่อกะ, รหัสหยุด / NG และการแจ้งเตือน", "OEE.* ถูก sync จาก FiSMaC (MySQL) โดย poller · ประวัติคัดลอกจาก CHR-OEE (สคริปต์ 187) · OEE.ColumnMaps = ชื่อเดิม -> ชื่อใหม่", "#0e7490", '<path d="M4 19V9M10 19V5M16 19v-8M22 19H2"/><circle cx="19" cy="6" r="2"/>'),
    ("LG", "LG DELIVERY SCHEDULE", "ไฟล์แผนส่งของลูกค้า LG ที่นำเข้า แยกเป็นรายการและช่องรายวัน", "", "#0369a1", '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>'),
]


def mask(t):
    """Hide server addresses / share paths / passwords before a script is published in the page."""
    t = re.sub(r"(?i)\\\\[^\s'\"]+|//\d{1,3}(?:\.\d{1,3}){3}[^\s'\"]*", "<SHARE PATH>", t)
    t = re.sub(r"\b\d{1,3}(?:\.\d{1,3}){3}\b", "<SERVER>", t)
    return re.sub(r"(?i)(password|pwd)\s*=\s*[^;'\"\s]+", r"\1=<HIDDEN>", t)


def load_meta(arg):
    if not arg:
        return json.loads((DATA / "meta.json").read_text(encoding="utf-8"))
    T, syn, mods = {}, [], []
    rows = [[x.strip() for x in l.rstrip("\r\n").split("|")] for l in open(arg, encoding="utf-8") if "|" in l]
    for f in rows:
        if f[0] == "T":
            T[f[1] + "." + f[2]] = dict(s=f[1], n=f[2], rows=int(f[3] or 0), created=f[4], cols=[], fk=[], idx=[], chk=[], trg=[])
    for f in rows:
        k, key = f[0], f[1] + "." + f[2]
        if k == "C": T[key]["cols"].append(dict(i=int(f[3]), n=f[4], t=f[5], nl=f[6][0] == "1", id=f[6][1] == "1", cp=f[6][2] == "1", df=f[7], pk=f[8] == "PK"))
        elif k == "F": T[key]["fk"].append(dict(c=f[3], ref=f[4], rc=f[5]))
        elif k == "I": T[key]["idx"].append(dict(n=f[3], u=f[4] == "U", cols=f[5], flt=f[6]))
        elif k == "K": T[key]["chk"].append(dict(n=f[3], d=f[4]))
        elif k == "G": T[key]["trg"].append(f[3])
        elif k == "S": syn.append(dict(n=f[1] + "." + f[2], to=f[3]))
        elif k == "V": mods.append(dict(n=f[1] + "." + f[2], t=f[3]))
    for t in T.values(): t["cols"].sort(key=lambda c: c["i"])
    m = dict(tables=sorted(T.values(), key=lambda t: (t["s"], t["n"])), syn=syn, mods=sorted(mods, key=lambda x: x["n"]))
    (DATA / "meta.json").write_text(json.dumps(m, ensure_ascii=False, indent=0), encoding="utf-8")
    return m


def main():
    arg = sys.argv[sys.argv.index("--meta") + 1] if "--meta" in sys.argv else None
    m = load_meta(arg)
    systems = [tuple(x) for x in json.loads((DATA / "systems.json").read_text(encoding="utf-8"))] if (DATA / "systems.json").exists() else SYSTEMS
    desc = {}
    for p in sorted((DATA / "desc").glob("*.json")):
        desc.update(json.loads(p.read_text(encoding="utf-8")))
    guide = json.loads((DATA / "guide.json").read_text(encoding="utf-8"))
    howto_p = DATA / "howto.json"
    howto = json.loads(howto_p.read_text(encoding="utf-8")) if howto_p.exists() else {}
    lib, LIM = [], 40_000  # embed script text up to 40 KB, bigger ones are only linked
    lib_p, sql_dir = DATA / "scripts.json", HERE.parent.parent / "database" / "nexus"
    for x in (json.loads(lib_p.read_text(encoding="utf-8")) if lib_p.exists() else []):
        for key, f in (("src", x.get("file")), ("rb", x.get("rollback"))):
            fp = sql_dir / f if f else None
            if fp and fp.exists():
                if fp.stat().st_size <= LIM: x[key] = mask(fp.read_text(encoding="utf-8-sig", errors="replace"))
                else: x["big" if key == "src" else "big_rb"] = True
        lib.append(x)
    scene_p = HERE / "scene.js"
    scene = scene_p.read_text(encoding="utf-8").replace("</", "<\\/") if scene_p.exists() else ""
    keys = {s[0] for s in systems}
    out, missing = [], []
    for t in m["tables"]:
        full = t["s"] + "." + t["n"]
        d = desc.get(full) or {}
        if not d: missing.append(full)
        notes = d.get("cols") or {}
        sysk = d.get("sys") if d.get("sys") in keys else {"Kanban": "KANBAN", "EDP": "EDP", "PC": "PCWOF", "ProductionPlan": "PP", "Pallet": "PALLET", "ChemControl": "CHEM", "Mifc": "MIFC", "Bom": "BOM", "LG": "LG", "OEE": "OEE", "NPI": "NPI", "Master": "MASTER"}.get(t["s"], "MASTER")
        out.append(dict(s=t["s"], n=t["n"], sys=sysk, rows=t["rows"], created=t["created"], desc=d.get("desc", ""), used=d.get("used", ""), notes=d.get("notes", ""),
                        cols=[[c["n"], c["t"], c["nl"], c["id"], c["cp"], c["df"], c["pk"], notes.get(c["n"], "")] for c in t["cols"]],
                        fk=[[f["c"], f["ref"], f["rc"]] for f in t["fk"]], idx=[[x["n"], x["u"], x["cols"], x["flt"]] for x in t["idx"]],
                        chk=[[x["n"], x["d"]] for x in t["chk"]], trg=t["trg"]))
    # programmable objects (views / procs / functions / triggers): modules.json from modules.sql (SELECT only)
    TY = {"VIEW": "VIEW", "SQL_STORED_PROCEDURE": "PROC", "SQL_SCALAR_FUNCTION": "FUNC", "SQL_INLINE_TABLE_VALUED_FUNCTION": "FUNC", "SQL_TABLE_VALUED_FUNCTION": "FUNC", "SQL_TRIGGER": "TRIGGER"}
    mods_p = DATA / "modules.json"
    raw = json.loads(mods_p.read_text(encoding="utf-8")) if mods_p.exists() else []
    tsys = {t["s"] + "." + t["n"]: t["sys"] for t in out}
    mlist = []
    for x in raw:
        d = desc.get(x["n"]) or {}
        refs = sorted({r["r"] for r in (x.get("refs") or [])})
        guess = tsys.get(x.get("on") or "") or next((tsys[r] for r in refs if r in tsys), "MASTER")
        mlist.append(dict(n=x["n"], t=TY.get(x["t"], x["t"]), sys=d.get("sys") if d.get("sys") in keys else guess, on=x.get("on"),
                          refs=refs, ext=sorted({r["r"] for r in (x.get("ext") or [])}), created=x.get("created"), modified=x.get("modified"),
                          desc=d.get("desc", ""), how=d.get("how", ""), used=d.get("used", ""), care=d.get("care", ""), params=d.get("params", ""),
                          **{"def": mask(x.get("def") or "")}))
    names = {o["n"] for o in mlist}
    for mo in mlist: mo["by"] = sorted(o["n"] for o in mlist if mo["n"] in o["refs"])
    for mo in mlist: mo["refs"] = [r for r in mo["refs"] if r in tsys or r in names]
    used = {t["sys"] for t in out}
    data = dict(gen=datetime.date.today().isoformat(),
                sys=[dict(k=k, name=n, th=th, how=how, c=c, i=i) for k, n, th, how, c, i in systems if k in used],
                t=out, syn=m["syn"], mods=m["mods"], guide=guide, howto=howto, lib=lib, m=mlist)
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = (HERE / "template.html").read_text(encoding="utf-8").replace("__DATA__", js).replace("__SCENE__", scene)
    page_p = DATA / "page.json"
    if page_p.exists():
        page = json.loads(page_p.read_text(encoding="utf-8"))
        for a, b in page.get("replace", []): html = html.replace(a, b)
        html = html.replace("</head>", "<style>" + page.get("css", "") + "</style>\n</head>", 1)
    (DATA / "index.html").write_text(html, encoding="utf-8", newline="\n")
    print(f"tables {len(out)} - systems {len(data['sys'])} - no description: {len(missing)} {missing[:8]}")
    print(f"index.html {len(html) // 1024} KB")


if __name__ == "__main__":
    main()
