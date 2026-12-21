using System.Globalization;
using System.Text.RegularExpressions;
using CHR.Nexus.Api.Web;
using Microsoft.AspNetCore.Mvc;
using Nexus.Helpers;
using Nexus.Services;

namespace CHR.Nexus.Api.Controllers;

// 🏭 MANUFACTURING › KANBAN (SystemID MFG_KANBAN, schema Kanban - scripts 72 + 73)
//   GET  /api/kanban                      : everything the 4 pages need (Dashboard · Kanban Management · สะสม / รับยอด · สั่งผลิต) in one call
//   Kanban Management: kanbans (ADD / EDIT / DEL) + flow (EDIT) · สะสมยอด: scans (ADD / DEL) + rule target / auto (EDIT)
//   รับยอด: receipts (ADD = receive · DEL = return) · สั่งผลิต: orders (ADD / DEL) · every write -> Activity Log · screens refresh live ("kanban")
[Route("api/kanban")]
public sealed class KanbanController : AppController
{
    private readonly KanbanService _svc = new();
    private IActionResult NotReady() => Fail("ฐานข้อมูลยังไม่มีตาราง KANBAN (database/nexus/72_Mfg_Kanban.sql + 73_Mfg_Kanban_Part.sql)");
    private IActionResult Guard(bool ok) => !ok ? Deny() : !DbSchema.HasKanban ? NotReady() : null;
    private static string Text(string s, int max) { s = Regex.Replace((s ?? "").Trim(), @"\s+", " "); return s.Length == 0 ? null : s.Length > max ? s[..max] : s; }
    private static string Up(string s, int max) => Text(s, max)?.ToUpperInvariant();
    // KANBAN MANAGEMENT lives in MASTER DATA (นนท์ 2026-11-28): Master Data rights OR Manufacturing › Kanban rights manage kanbans / formulas / flow / rules
    private bool MView => Me?.CanViewKanban == true || Me?.CanViewMasterData == true;
    private bool MAdd => Me?.CanAddKanban == true || Me?.CanAddMasterData == true;
    private bool MEdit => Me?.CanEditKanban == true || Me?.CanEditMasterData == true;
    private bool MDelete => Me?.CanDeleteKanban == true || Me?.CanDeleteMasterData == true;

    [HttpGet]
    public IActionResult All()
    {
        if (Guard(MView || Me?.CanViewKanbanAcc == true) is { } g) return g;
        try
        {
            return Ok(new
            {
                can = new { add = MAdd, edit = MEdit, delete = MDelete, accAdd = Me?.CanAddKanbanAcc == true, accClear = Me?.CanClearKanbanAcc == true, accDelete = Me?.CanDeleteKanbanAcc == true },   // สะสมยอด / รับยอด buttons (MFG_KANBAN_ACC)
                kanbans = _svc.Kanbans(),
                orders = _svc.Orders(),
                receipts = _svc.Receipts(),
                scans = _svc.Scans(),
                options = _svc.Options(),
                stuck = _svc.Stuck(),
                formulas = _svc.Formulas(),
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูล KANBAN ไม่สำเร็จ"); }
    }

    // KANBAN BOARD (S8): cards of one day by zone / point · ?date=yyyy-MM-dd (default today, past days are read-only: no assign buttons) · สั่งผลิต itself = POST cards/{id}/dispatch (MFG_KANBAN_ASSIGN, WorkstationController)
    [HttpGet("board")]
    public IActionResult Board([FromQuery] string date, [FromQuery] string type = null, [FromQuery] string from = null, [FromQuery] int days = 1)
    {
        if (Guard(MView || Me?.CanViewKanbanBoard == true) is { } g) return g;
        if (!DbSchema.HasStationFloor) return Fail("ฐานข้อมูลยังไม่มีตารางหน้างาน กรุณารันสคริปต์ database/nexus/120_Station_Login_Box_Count.sql ก่อน");
        DateTime day = DateTime.Today;
        if (!string.IsNullOrWhiteSpace(date) && !DateTime.TryParseExact(date.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day)) return Fail("วันที่ไม่ถูกต้อง (yyyy-MM-dd)");
        // WEEK view: ?from=yyyy-MM-dd&days=1..7 = the whole range in one read (same right, read-only)
        if (days < 1 || days > 7) return Fail("จำนวนวัน (days) ต้องอยู่ระหว่าง 1-7");
        if (!string.IsNullOrWhiteSpace(from) && !DateTime.TryParseExact(from.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day)) return Fail("วันที่ไม่ถูกต้อง (yyyy-MM-dd)");
        if (day.Year < 2000 || day.Year > 2100) return Fail("วันที่ไม่ถูกต้อง (yyyy-MM-dd)");
        try { return Ok(_svc.Board(day, Me?.CanAssignKanban == true, Regex.IsMatch(type ?? "", "^[A-Za-z_]{1,20}$") ? type.ToUpperInvariant() : null, days)); }
        catch (Exception ex) { return Fail(ex, "โหลด KANBAN BOARD ไม่สำเร็จ"); }
    }

    // KANBAN BOARD card click: part + every step FG / NG + NG reasons (read-only, same right as the board)
    [HttpGet("board/cards/{id:int}")]
    public IActionResult BoardCard(int id)
    {
        if (Guard(MView || Me?.CanViewKanbanBoard == true) is { } g) return g;
        if (!DbSchema.HasStationFloor) return Fail("ฐานข้อมูลยังไม่มีตารางหน้างาน กรุณารันสคริปต์ database/nexus/120_Station_Login_Box_Count.sql ก่อน");
        try { return _svc.BoardCard(id) is { } r ? Ok(r) : Fail("ไม่พบการ์ดใบนี้ (อาจถูกลบไปแล้ว)"); }
        catch (Exception ex) { return Fail(ex, "โหลดรายละเอียดการ์ดไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- KANBAN MANAGEMENT
    // part list for the form (PART A / PART NO / Product Name typeahead · filtered by the picked customer on screen)
    [HttpGet("parts")]
    public IActionResult Parts()
    {
        if (Guard(MView) is { } g) return g;
        try { return Ok(_svc.Parts()); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการ PART ไม่สำเร็จ"); }
    }

    // PartId = Part Information row · PART A / PART NO / Product Name are copied from it on the server (screen values are not trusted)
    // PerBox = PACKING (auto from the part's PackSize, editable) · FormulaId null = default formula · OrderQty / Note are no longer edited (kept as they are)
    // KanbanType = Kanban.KanbanTypes code (script 117) · null = keep the current type (new Kanban: PRODUCTION)
    public sealed record KanbanRequest(string Code, int? PartId, string Customer, int PerBox, int? FormulaId, string Zone, string KanbanType = null,
                                       string WithdrawKind = null, string QtyMode = null, decimal? StdQty = null, string MachineType = null, string MachineCode = null, string SubZone = null);

    // pickers of the type forms (Kanban rights, not PpSetup): WITHDRAWAL item by kind (same stock mapping as BOM) · SETUP machine list with STD setup minutes
    [HttpGet("items")]
    public IActionResult Items(string kind, string q, string customer = null)
    {
        if (Guard(MView) is { } g) return g;
        try { return Ok(new BomService().Items(kind, q, Up(customer, 50))); }
        catch (Exception ex) { return Fail(ex, "ค้นหารายการไม่สำเร็จ"); }
    }

    [HttpGet("machines")]
    public IActionResult Machines()
    {
        if (Guard(MView) is { } g) return g;
        try { var (machines, machineTypes) = new BomService().MachineList(); return Ok(new { machines, machineTypes }); }
        catch (Exception ex) { return Fail(ex, "โหลดเครื่องจักรไม่สำเร็จ"); }
    }

    [HttpGet("types")]
    public IActionResult Types()
    {
        if (Guard(MView) is { } g) return g;
        try { return Ok(_svc.Types()); }
        catch (Exception ex) { return Fail(ex, "โหลด KANBAN TYPE ไม่สำเร็จ"); }
    }

    [HttpPost("kanbans")]
    public IActionResult Add([FromBody] KanbanRequest req) => Save(0, req);

    [HttpPut("kanbans/{id:int}")]
    public IActionResult Edit(int id, [FromBody] KanbanRequest req) => Save(id, req);

    private IActionResult Save(int id, KanbanRequest q)
    {
        if (Guard(id == 0 ? MAdd : MEdit) is { } g) return g;
        var old = id == 0 ? null : _svc.Kanban(id);
        if (id != 0 && old == null) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
        if (old?.BomId != null) return Fail("Kanban นี้สร้างจาก BOM อัตโนมัติ แก้ที่ BOM ROUTING / PRODUCTION ORDER");
        // CODE is generated by the server (KBB- / KBPI- / KBS-): blank on POST = generate · PUT never changes the code (นนท์ 2026-12-21)
        var r = new KanbanRow { Code = id != 0 ? old.Code : Up(q?.Code, 60) ?? "", Customer = Up(q?.Customer, 50), PerBox = q?.PerBox ?? 0, Zone = Up(q?.Zone, 50) };
        if (id == 0 && r.Code.Length > 0 && !MasterDataController.CodeOk.IsMatch(r.Code)) return Fail($"รหัสงาน \"{r.Code}\" ใช้ไม่ได้\nใช้ได้เฉพาะ A-Z 0-9 เว้นวรรค - _ . / & ( ) ยาวไม่เกิน 50 ตัว");
        // KANBAN TYPE decides the form: PRODUCTION as before · WITHDRAWAL = kind + item (part) + qty mode · SETUP = machine (part optional) · fields of the other types are nulled (script 141)
        string ktype = Up(q?.KanbanType, 20) ?? (id != 0 ? _svc.Kanban(id)?.KanbanType : null) ?? "PRODUCTION";
        int partId = q?.PartId ?? 0, mainPack = 0;
        if (id == 0 && ktype == "SETUP") return Fail("ไม่ต้องสร้าง Kanban Setup แล้ว · Setup มาจากเครื่องจักรใน BOM");
        if (partId == 0 && ktype != "SETUP") return Fail("กรุณาเลือก PART / PART NO / PRODUCT NAME");
        if (partId != 0)
        {
            var part = _svc.Part(partId, ktype == "WITHDRAWAL");
            if (part == null) return Fail("ไม่พบ PART นี้ใน Part Information (อาจถูกปิดใช้งาน) กรุณาเลือกใหม่");
            (r.PartId, r.PartA, r.PartNo, r.Name) = (partId, Text(part.PartA, 50), Text(part.PartNo, 100), Text(part.Name, 200) ?? Text(part.PartA, 200));
            r.Customer ??= Up(part.Customer, 50);
            mainPack = part.PackSize;
            if (ktype == "MAIN" && !string.IsNullOrEmpty(part.Customer) && !string.Equals(r.Customer, part.Customer.Trim(), StringComparison.OrdinalIgnoreCase)) return Fail("CUSTOMER ไม่ตรงกับ PART นี้ กรุณาเลือกใหม่");
        }
        if (KanbanService.CleanTypeFields(ktype, partId == 0 ? null : partId, new(q?.WithdrawKind, q?.QtyMode, q?.StdQty, q?.MachineType, q?.MachineCode), code => new ZoneService().MachineExists(code), out var tf) is { } tfErr) return Fail(tfErr);
        (r.WithdrawKind, r.QtyMode, r.StdQty, r.MachineType, r.MachineCode) = (tf.WithdrawKind, tf.QtyMode, tf.StdQty, tf.MachineType, tf.MachineCode);
        if (ktype == "SETUP") r.MachineType = new ZoneService().MachineTypeOf(tf.MachineCode) ?? r.MachineType;   // client picks MACHINE NAME + code; the type comes from Machine Information
        r.SubZone = old?.SubZone;   // old SETUP rows keep what they have
        if (ktype == "MAIN") r.Zone = null;   // MAIN kanban: zones live in its SET FLOW, not on the master (script 203)
        else if (ktype != "PRODUCTION" && string.IsNullOrEmpty(r.Zone)) return Fail("กรุณาเลือก ZONE");
        if (ktype == "MAIN" && string.IsNullOrEmpty(r.Customer)) return Fail("กรุณาเลือก CUSTOMER");
        if (ktype == "WITHDRAWAL" && tf.WithdrawKind == "FG" && string.IsNullOrEmpty(r.Customer)) return Fail("กรุณาเลือก CUSTOMER (เบิก FG)");
        if (ktype == "SETUP") r.Name ??= $"SETUP {tf.MachineCode}";
        if (ktype is "PRODUCTION" or "WITHDRAWAL")
        {
            if (KanbanService.CleanSubZone(r.Zone, q?.SubZone, KanbanService.SubZoneExists, out var sz) is { } szErr) return Fail(szErr);
            r.SubZone = sz;   // blank = whole zone
        }
        else if (ktype == "MAIN") r.SubZone = null;
        FormulaIdOrNull(q, ktype, r, out var ferr);
        if (ferr != null) return Fail(ferr);
        if (ktype == "MAIN") r.PerBox = mainPack > 0 ? mainPack : 1;   // MAIN: PACKING = part PackSize (or 1), no formula / qty
        if (r.PerBox is < 1 or > 1_000_000) return Fail("PACKING ต้องเป็นจำนวนเต็ม 1 - 1,000,000 ชิ้นต่อกล่อง");
        (r.OrderQty, r.Note) = (old?.OrderQty ?? r.PerBox, old?.Note);
        if (r.Zone != old?.Zone && !ZoneService.ZoneExists(r.Zone)) return Fail($"ไม่พบ ZONE \"{r.Zone}\" ใน Master Data › Model Line");
        r.KanbanType = Up(q.KanbanType, 20) ?? old?.KanbanType ?? "PRODUCTION";
        if (DbSchema.HasKanbanType && r.KanbanType != old?.KanbanType && !KanbanService.TypeActive(r.KanbanType)) return Fail($"ไม่พบ KANBAN TYPE \"{r.KanbanType}\" (หรือปิดใช้งานอยู่) กรุณาเลือกใหม่");
        // the code is built from type (+ SETUP machine) and never changes on edit -> both are fixed after create
        if (old != null && r.KanbanType != (old.KanbanType ?? "PRODUCTION")) return Fail("แก้ไข KANBAN TYPE ไม่ได้ (รหัส Kanban ผูกกับประเภท) กรุณาสร้าง Kanban ใหม่");
        if (old != null && r.KanbanType == "SETUP" && !string.IsNullOrEmpty(old.MachineCode) && !string.Equals(r.MachineCode, old.MachineCode, StringComparison.OrdinalIgnoreCase)) return Fail($"แก้ไขเครื่องจักรของ {old.Code} ไม่ได้ กรุณาสร้าง Kanban Setup ใหม่");
        if (r.Code.Length > 0 && _svc.CodeExists(r.Code, id)) return Fail($"มีรหัสงาน \"{r.Code}\" อยู่แล้ว");
        try
        {
            int newId = _svc.Save(id, r, Uid);
            string now = $"{r.Code} | {r.PartA} | {r.PartNo ?? "-"} | {r.Name} | {r.Customer ?? "-"} | PACKING {r.PerBox} | FORMULA {r.FormulaName} | ZONE {r.Zone ?? "-"}{(r.SubZone != null ? $" / {r.SubZone}" : "")} | TYPE {r.KanbanType}{(r.KanbanType == "WITHDRAWAL" ? $" | {r.WithdrawKind}" : r.KanbanType == "SETUP" ? $" | MACHINE {r.MachineCode}" : "")}";
            LogService.WriteLog(Uid, old == null ? "KANBAN_ADD" : "KANBAN_EDIT",
                old == null ? "Kanban: " + now : $"Kanban: {old.Code} | {old.PartA ?? "-"} | {old.PartNo ?? "-"} | {old.Name} | {old.Customer ?? "-"} | PACKING {old.PerBox} | FORMULA {old.FormulaName ?? "-"} | ZONE {old.Zone ?? "-"} | TYPE {old.KanbanType ?? "-"} > {now}", r.Code);
            return Ok(new { id = newId, message = old == null && r.KanbanType == "MAIN" ? $"บันทึก Kanban หลัก {r.Code} แล้ว · SET FLOW ต่อได้เลย" : $"บันทึก Kanban {r.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    // shortcut: WITHDRAWAL / SETUP store PerBox = 1 and no formula / qty (PerBox is NOT NULL > 0) · only PRODUCTION uses PACKING + formula
    private void FormulaIdOrNull(KanbanRequest q, string ktype, KanbanRow r, out string err)
    {
        err = null;
        if (ktype != "PRODUCTION") { (r.PerBox, r.FormulaId, r.FormulaName) = (1, null, null); return; }
        var fo = q.FormulaId is int fid ? _svc.Formulas().FirstOrDefault(f => f.Id == fid) : null;
        if (q.FormulaId != null && fo == null) { err = "ไม่พบสูตรคำนวณที่เลือก (อาจถูกลบไปแล้ว) กรุณาเลือกใหม่"; return; }
        (r.FormulaId, r.FormulaName) = (fo?.IsDefault == true ? null : fo?.Id, fo?.Name ?? "DEFAULT");
    }

    // preview of the generated code for the form (nothing is reserved): code = null + Thai message when the input is missing / the SETUP machine already has a Kanban
    [HttpGet("next-code")]
    public IActionResult NextCode(string type, string zone, string customer, string machine)
    {
        if (Guard(MView) is { } g) return g;
        try { var (code, message) = _svc.NextCode(Up(type, 20) ?? "", Up(zone, 50), Up(customer, 50), Up(machine, 50)); return Ok(new { code, message }); }
        catch (Exception ex) { return Fail(ex, "สร้างรหัสตัวอย่างไม่สำเร็จ"); }
    }

    [HttpDelete("kanbans/{id:int}")]
    public IActionResult Delete(int id)
    {
        if (Guard(MDelete) is { } g) return g;
        var old = _svc.Kanban(id);
        if (old == null) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
        if (old.BomId != null) return Fail("Kanban นี้สร้างจาก BOM อัตโนมัติ แก้ที่ BOM ROUTING / PRODUCTION ORDER");
        if (old.Used > 0) return Fail($"ลบไม่ได้: Kanban {old.Code} มีประวัติการใช้งานแล้ว (สะสมยอด / รับยอด / สั่งผลิต)");
        var mains = _svc.MainsUsing(id);
        if (mains.Count > 0) return Fail($"ลบไม่ได้: Kanban {old.Code} ถูกใช้ใน FLOW ของ Kanban หลัก {string.Join(", ", mains)}");
        try
        {
            _svc.Delete(id);
            LogService.WriteLog(Uid, "KANBAN_DELETE", $"Kanban: {old.Code} | {old.Name}", old.Code);
            return Ok(new { message = $"ลบ Kanban {old.Code} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- card formulas (like Max-Min formulas · rights = EDIT)
    public sealed record FormulaRequest(int Id, string Name, string RoundMode, decimal AllowancePct);
    private static string Fx(KFormula f) => $"{f.Name} | {f.RoundMode} | +{f.AllowancePct:0.##}%";

    [HttpPost("formulas")]
    public IActionResult SaveFormula([FromBody] FormulaRequest req)
    {
        if (Guard(MEdit) is { } g) return g;
        string name = Up(req?.Name, 100);
        string round = (req?.RoundMode ?? "").Trim().ToUpperInvariant();
        decimal pct = Math.Round(req?.AllowancePct ?? -1, 2);
        if (name == null) return Fail("กรุณากรอกชื่อสูตร (FORMULA NAME)");
        if (round is not ("UP" or "NEAREST" or "DOWN")) return Fail("กรุณาเลือกวิธีปัดเศษ (ROUND)");
        if (pct is < 0 or > 100) return Fail("เผื่อ (ALLOWANCE) ต้องอยู่ระหว่าง 0 - 100 %");
        var old = req.Id == 0 ? null : _svc.Formulas().FirstOrDefault(f => f.Id == req.Id);
        if (req.Id != 0 && old == null) return Fail("ไม่พบสูตรนี้ (อาจถูกลบไปแล้ว)");
        if (_svc.FormulaNameExists(name, req.Id)) return Fail($"มีชื่อสูตร \"{name}\" อยู่แล้ว");
        try
        {
            int id = _svc.SaveFormula(req.Id, name, round, pct, Uid);
            var now = new KFormula { Name = name, RoundMode = round, AllowancePct = pct };
            LogService.WriteLog(Uid, old == null ? "KANBAN_FORMULA_ADD" : "KANBAN_FORMULA_EDIT", old == null ? "Formula: " + Fx(now) : $"Formula: {Fx(old)} > {Fx(now)}", name);
            return Ok(new { id, message = $"บันทึกสูตร {name} แล้ว" + (old?.Used > 0 ? $" · มีผลกับ Kanban {old.Used} รายการ (ใบสั่งผลิตถัดไป)" : "") });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกสูตรไม่สำเร็จ"); }
    }

    [HttpDelete("formulas/{id:int}")]
    public IActionResult DeleteFormula(int id)
    {
        if (Guard(MEdit) is { } g) return g;
        var f = _svc.Formulas().FirstOrDefault(x => x.Id == id);
        if (f == null) return Fail("ไม่พบสูตรนี้ (อาจถูกลบไปแล้ว)");
        if (f.IsDefault) return Fail("สูตรมาตรฐาน (DEFAULT) ลบไม่ได้");
        if (f.Used > 0) return Fail($"ลบไม่ได้: มี Kanban ใช้สูตรนี้อยู่ {f.Used} รายการ");
        try
        {
            _svc.DeleteFormula(id);
            LogService.WriteLog(Uid, "KANBAN_FORMULA_DELETE", "Formula: " + Fx(f), f.Name);
            return Ok(new { message = $"ลบสูตร {f.Name} แล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "ลบสูตรไม่สำเร็จ"); }
    }

    public sealed record StepDto(string Zone, string Point, string SubZone = null, string MapPoint = null, List<int> Subs = null);
    public sealed record FlowRequest(List<StepDto> Steps);

    private static (List<KStep> Steps, string Error) CleanSteps(List<StepDto> src)
    {
        var steps = (src ?? new()).Select(s => new KStep(Up(s?.Zone, 50), Text(s?.Point, 100), Text(s?.SubZone, 100), Text(s?.MapPoint, 150), s?.Subs?.Where(x => x > 0).Distinct().ToList())).ToList();
        if (steps.Count == 0) return (steps, "กรุณากำหนดจุดใน FLOW อย่างน้อย 1 จุด");
        if (steps.Count > 20) return (steps, "FLOW กำหนดได้ไม่เกิน 20 จุด");
        int bad = steps.FindIndex(s => s.Zone == null || s.Point == null);
        if (bad >= 0) return (steps, $"จุดที่ {bad + 1}: กรุณาเลือก ZONE และสถานีงาน / เครื่องจักรให้ครบ");
        // a step is a production zone, STORE (point STORE-WIP / STORE-FG) or FINAL (point = a FINAL point), script 116
        bad = steps.FindIndex(s => ZoneService.IsStoreStep(s.Zone) && !ZoneService.StoreStepOk(s.Zone, s.Point));
        if (bad >= 0) return (steps, $"จุดที่ {bad + 1}: ไม่พบ {steps[bad].Zone} \"{steps[bad].Point}\" ใน Master Data › Model Line (หรือปิดใช้งานอยู่)");
        bad = steps.FindIndex(s => !ZoneService.IsStoreStep(s.Zone) && !ZoneService.ZoneExists(s.Zone));
        if (bad >= 0) return (steps, $"จุดที่ {bad + 1}: ไม่พบ ZONE \"{steps[bad].Zone}\" ใน Master Data › Model Line");
        return (steps, KanbanService.CleanFlowPlaces(steps, KanbanService.SubZoneExists, KanbanService.MapPointExists));
    }

    [HttpPut("kanbans/{id:int}/flow")]
    public IActionResult SetFlow(int id, [FromBody] FlowRequest req)
    {
        if (Guard(MEdit || MAdd) is { } g) return g;   // ADD can finish the flow of a Kanban just created
        var old = _svc.Kanban(id);
        if (old == null) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
        if (old.BomId != null) return Fail("Kanban นี้สร้างจาก BOM อัตโนมัติ แก้ที่ BOM ROUTING / PRODUCTION ORDER");
        if (!old.IsMain) return Fail("Kanban ย่อยไม่ต้อง SET FLOW (SET FLOW ที่ Kanban หลัก แล้วเลือก Kanban ย่อยในแต่ละจุด)");
        if (old.Steps.Count > 0 && Me.CanEditKanban != true) return Deny("แก้ไข FLOW ที่ตั้งไว้แล้ว ต้องมีสิทธิ์ EDIT");
        var (steps, err) = CleanSteps(req?.Steps);
        if (err != null) return Fail(err);
        bool anySubs = steps.Any(s => s.Subs is { Count: > 0 });
        if (anySubs && !DbSchema.HasFlowStepKanbans) return Fail("ฐานข้อมูลยังไม่มีตารางผูก Kanban ย่อย กรุณารันสคริปต์ database/nexus/203_Kanban_Main.sql ก่อน");
        if (anySubs)
        {
            var types = _svc.TypesOf(steps.SelectMany(s => s.Subs ?? new()));
            if (KanbanService.CleanSubs(steps, sid => types.GetValueOrDefault(sid)) is { } subErr) return Fail(subErr);
        }
        try
        {
            _svc.SetFlow(id, steps, Uid);
            LogService.WriteLog(Uid, "KANBAN_FLOW", $"Kanban: {old.Code} | {(old.Steps.Count == 0 ? "-" : string.Join(" > ", old.Steps.Select(s => s.Point)))} > {string.Join(" > ", steps.Select(s => $"{s.Point} ({s.Zone}){(s.Subs is { Count: > 0 } ? $" [{s.Subs.Count} sub]" : "")}"))}", old.Code);
            return Ok(new { message = $"บันทึก FLOW ของ {old.Code} แล้ว ({steps.Count} จุด) · พร้อมใช้งาน" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึก FLOW ไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- สะสมยอด / รับยอด
    public sealed record RuleRequest(int Target, bool Auto);

    [HttpPut("kanbans/{id:int}/rule")]
    public IActionResult SetRule(int id, [FromBody] RuleRequest req)
    {
        if (Guard(MEdit) is { } g) return g;
        var k = _svc.Kanban(id);
        if (k == null) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
        int target = req?.Target ?? 0;
        if (target is < 0 or > 100_000_000) return Fail("ยอดที่กำหนดต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป");
        try
        {
            int got = _svc.SetRule(id, target, req?.Auto == true, Uid);
            LogService.WriteLog(Uid, "KANBAN_RULE", $"Kanban: {k.Code} | Target {k.Target} > {target} | Auto {(k.Auto ? "ON" : "OFF")} > {(req?.Auto == true ? "ON" : "OFF")}" + (got > 0 ? $" | Auto received {got}" : ""), k.Code);
            return Ok(new { message = $"บันทึกยอดที่กำหนดของ {k.Code} แล้ว" + (got > 0 ? $"\nAUTO รับยอด {got:N0} ชิ้นไปรอสั่งผลิตแล้ว" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    public sealed record ScanRequest(int KanbanId, int Qty, string Ref);

    [HttpPost("scans")]
    public IActionResult AddScan([FromBody] ScanRequest req)
    {
        if (Guard(Me?.CanAddKanbanAcc == true) is { } g) return g;
        var k = _svc.Kanban(req?.KanbanId ?? 0);
        if (k == null) return Fail("กรุณาเลือก Kanban");
        if (req.Qty is < 1 or > 100_000_000) return Fail("จำนวนต้องเป็นจำนวนเต็มมากกว่า 0");
        string refNo = Up(req.Ref, 50);
        try
        {
            int got = _svc.AddScan(k.Id, req.Qty, refNo, Uid);
            LogService.WriteLog(Uid, "KANBAN_SCAN_ADD", $"Kanban: {k.Code} | +{req.Qty} | Ref {refNo ?? "-"}" + (got > 0 ? $" | Auto received {got}" : ""), k.Code);
            return Ok(new { message = $"เพิ่มยอดสะสม {k.Code} +{req.Qty:N0} ชิ้นแล้ว" + (got > 0 ? $"\nAUTO รับยอด {got:N0} ชิ้นไปรอสั่งผลิตแล้ว" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    [HttpDelete("scans/{id:int}")]
    public IActionResult DeleteScan(int id)
    {
        if (Guard(Me?.CanDeleteKanbanAcc == true) is { } g) return g;
        try
        {
            var s = _svc.DeleteScan(id);
            var k = _svc.Kanban(s.KanbanId);
            LogService.WriteLog(Uid, "KANBAN_SCAN_DELETE", $"Kanban: {k?.Code} | -{s.Qty} | Ref {s.Ref ?? "-"}", k?.Code ?? "");
            return Ok(new { message = $"ลบยอดสะสม {s.Qty:N0} ชิ้นแล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }

    // CLEAR (script 129): total restarts at 0 by a marker row, history stays · MFG_KANBAN_ACC DEL (old: MFG_KANBAN ADD) · id 0 = every Kanban with a total
    [HttpPost("kanbans/{id:int}/clear")]
    public IActionResult Clear(int id)
    {
        if (Guard(Me?.CanClearKanbanAcc == true) is { } g) return g;
        try
        {
            var list = id == 0 ? _svc.Kanbans().Where(k => k.Acc != 0).ToList() : new[] { _svc.Kanban(id) }.Where(k => k != null).ToList();
            if (id != 0 && list.Count == 0) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
            int n = 0, pcs = 0;
            foreach (var k in list)
            {
                int q = _svc.Clear(k.Id, Uid);
                if (q == 0) continue;
                n++; pcs += q;
                LogService.WriteLog(Uid, "KANBAN_ACC_CLEAR", $"Kanban: {k.Code} | Cleared {q} (accumulated -> 0)", k.Code);
            }
            return Ok(new { message = n == 0 ? "ไม่มียอดสะสมให้ล้าง" : id == 0 ? $"ล้างยอดสะสม {n:N0} Kanban ({pcs:N0} ชิ้น) แล้ว" : $"ล้างยอดสะสม {list[0].Code} ({pcs:N0} ชิ้น) แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ล้างยอดสะสมไม่สำเร็จ"); }
    }

    public sealed record ReceiveRequest(int KanbanId, int Qty);

    [HttpPost("receipts")]
    public IActionResult Receive([FromBody] ReceiveRequest req)
    {
        if (Guard(Me?.CanAddKanbanAcc == true) is { } g) return g;
        var k = _svc.Kanban(req?.KanbanId ?? 0);
        if (k == null) return Fail("ไม่พบ Kanban นี้ (อาจถูกลบไปแล้ว)");
        try
        {
            _svc.Receive(k.Id, req.Qty, Uid);
            LogService.WriteLog(Uid, "KANBAN_RECEIVE", $"Kanban: {k.Code} | Qty {req.Qty} | Accumulated before {k.Acc}", k.Code);
            return Ok(new { message = $"รับยอด {k.Code} {req.Qty:N0} ชิ้นไปรอสั่งผลิตแล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "รับยอดไม่สำเร็จ"); }
    }

    [HttpDelete("receipts/{id:int}")]
    public IActionResult ReturnReceipt(int id)
    {
        if (Guard(Me?.CanDeleteKanbanAcc == true) is { } g) return g;
        try
        {
            var r = _svc.ReturnReceipt(id);
            LogService.WriteLog(Uid, "KANBAN_RECEIVE_RETURN", $"Kanban: {r.Code} | Qty {r.Qty} back to accumulated", r.Code);
            return Ok(new { message = $"คืนยอด {r.Code} {r.Qty:N0} ชิ้นกลับไปที่ยอดสะสมแล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "คืนยอดไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- สั่งผลิต
    public sealed record OrderRequest(int KanbanId, int Qty, string FlowMode, string PlannedStart, List<StepDto> Steps, int? ReceiptId);

    [HttpPost("orders")]
    public IActionResult AddOrder([FromBody] OrderRequest req)
    {
        if (Guard(Me?.CanAddKanban == true) is { } g) return g;
        var k = _svc.Kanban(req?.KanbanId ?? 0);
        if (k == null) return Fail("กรุณาเลือก Kanban");
        if (req.Qty is < 1 or > 100_000_000) return Fail("กรุณากรอกจำนวนที่สั่งผลิต (จำนวนเต็มมากกว่า 0)");
        if (k.BomId != null) return Fail("Kanban นี้สร้างจาก BOM อัตโนมัติ แก้ที่ BOM ROUTING / PRODUCTION ORDER");
        string mode = (req.FlowMode ?? "STANDARD").ToUpperInvariant();
        if (mode is not ("STANDARD" or "TEMP")) return Fail("รูปแบบ FLOW ไม่ถูกต้อง");
        List<KStep> steps;
        if (mode == "STANDARD")
        {
            if (k.Steps.Count == 0) return Fail($"Kanban {k.Code} ยังไม่ได้ตั้งค่า FLOW (ยังไม่พร้อมใช้งาน)");
            steps = k.Steps;
        }
        else
        {
            string err;
            (steps, err) = CleanSteps(req.Steps);
            if (err != null) return Fail(err);
        }
        var fo = _svc.Formula(k.FormulaId);
        int cards = fo.Cards(req.Qty, k.PerBox);
        if (cards > KanbanService.MaxCards) return Fail($"ใบ Kanban เกิน {KanbanService.MaxCards:N0} ใบต่อการสั่งหนึ่งครั้ง ({cards:N0} ใบ) กรุณาแบ่งสั่ง");
        DateTime? planned = DateTime.TryParse(req.PlannedStart, CultureInfo.InvariantCulture, DateTimeStyles.None, out var p) ? p : null;
        try
        {
            int id = _svc.AddOrder(k.Id, req.Qty, k.PerBox, cards, mode, planned, steps, req.ReceiptId, Uid);
            LogService.WriteLog(Uid, "KANBAN_ORDER_ADD", $"Order #{id} | {k.Code} | Qty {req.Qty} = {cards} cards ({fo.Name}) | {mode} | {string.Join(" > ", steps.Select(s => s.Point))}" + (req.ReceiptId != null ? $" | Receipt #{req.ReceiptId}" : ""), k.Code);
            return Ok(new { id, message = $"สั่งผลิต {k.Code} แล้ว · {req.Qty:N0} ชิ้น = {cards:N0} ใบ Kanban" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "สั่งผลิตไม่สำเร็จ"); }
    }

    [HttpDelete("orders/{id:int}")]
    public IActionResult DeleteOrder(int id)
    {
        if (Guard(Me?.CanDeleteKanban == true) is { } g) return g;
        var o = _svc.Orders(1, id).FirstOrDefault();
        if (o == null) return Fail("ไม่พบใบสั่งผลิตนี้ (อาจถูกลบไปแล้ว)");
        if (DbSchema.HasBomPlan && _svc.IsProdOrderLinked(id)) return Fail("ใบสั่งนี้มาจาก PRODUCTION ORDER ให้ยกเลิกที่หน้า PRODUCTION ORDER");
        try
        {
            _svc.DeleteOrder(id);
            LogService.WriteLog(Uid, "KANBAN_ORDER_DELETE", $"Order #{id} | {o.Code} | Qty {o.Qty} = {o.Cards} cards" + (o.ReceiptId != null ? $" | Receipt #{o.ReceiptId} back to WAITING" : ""), o.Code);
            return Ok(new { message = $"ลบใบสั่งผลิต #{id} ({o.Code}) แล้ว" + (o.ReceiptId != null ? "\nยอดที่รับไว้กลับไปรอสั่งผลิต" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ"); }
    }
}
