using CHR.Nexus.Api.Web;
using Nexus.Helpers;
using Nexus.Models;
using Nexus.Services;
using Microsoft.AspNetCore.Mvc;

namespace CHR.Nexus.Api.Controllers;

// 🏷️ Inventory Registration (SystemID ProductControl) - ProductControlView + ProductControlViewModel + ADMIN (Level 1)
//   VIEW = เมนู + ดู + Export QR / ADD = ลงทะเบียน + IMPORT / EDIT = แก้ไข + SHOW/HIDE + รูปภาพ / DEL = ลบสินค้า
[Route("api/products")]
public sealed class ProductsController : AppController
{
    private const string KeyFilter = "ProductControl.Filter", KeyStocks = "ProductControl.Stocks";
    private readonly UploadCache _uploads;
    public ProductsController(UploadCache uploads) => _uploads = uploads;

    private readonly ProductControlService _svc = new();
    private readonly StockService _stocks = new();

    private static ProductControlLayout LayoutOf(Dictionary<int, ProductControlLayout> all, int? stkId) =>
        all.TryGetValue(stkId ?? 0, out var l) ? l : ProductControlColumns.Default(stkId ?? 0);

    // ---------------------------------------------------------------- หน้าจอ
    [HttpGet("meta")]
    public IActionResult Meta()
    {
        if (Me?.CanViewProductControl != true) return Deny();
        var all = _stocks.GetStocks();
        // 🔒 เห็นเฉพาะคลังที่มีสิทธิ์ VIEW · ทุกคลังมีสิทธิ์ = เลือก ALL STOCKS ได้
        var stocks = all.Where(s => PcView(s)).ToList();
        bool canAll = stocks.Count == all.Count;
        var layouts = new ProductControlLayoutService().GetAll();
        var sg = new ProductControlLayoutService().GetSuggestions();
        // 🏭 คลังชิ้นงาน EDP (ผูกด้วย StockID): ปุ่ม FILTER EDP + คอลัมน์ PART A / PART B ของคลังนั้น
        var edpCols = DbSchema.HasEdp ? new EdpService().PartStocks() : new Dictionary<int, string>();
        string savedFilter = UserSettings.Get(Uid, KeyFilter, "");
        string savedStocks = UserSettings.Get(Uid, KeyStocks, "");
        return Ok(new
        {
            can = new { add = Me.CanAddProduct, edit = Me.CanEditProduct, delete = Me.CanDeleteProduct, admin = Me.UserLevel == 1 },
            canAll,
            customFields = new CustomFieldService().GetDefs().Where(d => stocks.Any(s => s.StkId == d.StockId))
                                                   .Select(d => new { d.FieldId, d.StockId, key = d.Key, d.Label, type = d.DataType, d.Unit, options = d.Options.Select(o => o.Value),
                                                                     d.Suggest, d.AutoFrom, isNew = IsNew(d) }),
            // สิทธิ์ต่อคลัง: VIEW = ดูอย่างเดียว / ADD,EDIT = ติ๊กสินค้าเข้าคลัง + แก้ไข / DEL = ลบ
            stocks = stocks.Select(s => new { s.StkId, s.Code, s.Name, s.StockType, s.IsMain, s.CountCoil, s.ShowCoilRows, s.IsLiveView, s.SharePartsFrom, canView = true,
                                              edpCol = edpCols.TryGetValue(s.StkId, out var ec) ? ec : null,
                                              canAdd = PcAdd(s), canEdit = PcEdit(s), canDelete = PcDelete(s) }),
            columns = ProductControlColumns.All.Select(c => new { key = c.Key, label = c.Label }),
            layouts = stocks.Select(s => (int?)s.StkId).Prepend(null).Select(id => new { stkId = id ?? 0, layout = LayoutOf(layouts, id) }),
            suggestions = new { suppliers = sg.Suppliers, customers = sg.Customers, categories = sg.Categories },
            savedFilter = int.TryParse(savedFilter, out int f) && stocks.Any(s => s.StkId == f) ? f : canAll ? null : stocks.FirstOrDefault(s => s.IsMain)?.StkId ?? stocks.FirstOrDefault()?.StkId,
            savedStocks,
            hasCoilRegister = DbSchema.HasCoilRegister,
            hasSteelForm = DbSchema.HasSteelForm,
            hasPartUnit = DbSchema.HasPartUnit,
            hasPartStroke = DbSchema.HasPartStroke,
            hasPartModel = true /* 3D viewer ON (นนท์ 2026-11-30) */,
            partUnits = ProductControlService.PartUnits
        });
    }

    [HttpPost("filter")]
    public IActionResult SaveFilter([FromBody] int? stkId)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        UserSettings.Set(Uid, KeyFilter, stkId?.ToString() ?? "");
        return Ok();
    }

    // คลังที่ติ๊กไว้ตอนลงทะเบียนสินค้าใหม่ (จำค่าของผู้ใช้) "main|id,id"
    [HttpPost("default-stocks")]
    public IActionResult SaveDefaultStocks([FromBody] string value)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        UserSettings.Set(Uid, KeyStocks, value ?? "");
        return Ok();
    }

    private static object Row(ProductControlModel p, int masterCount = 0) => new
    {
        p.PtId, p.PartCode, p.PartName, p.PackSize, p.Category, p.Location, p.QRCodeData, p.Max, p.Min, p.Stock, supplier = p.CustomerCode,
        p.Customer, p.PartA, p.PartB, p.PartNo, p.Model, p.Stroke, p.StrokePcs, p.IsShow, p.IsShowMain, p.IsActive, p.ImageFileName,
        p.MotherCoil, p.CoilNo, p.CoilCount, masterCount, p.GroupKey,
        imageUrl = string.IsNullOrWhiteSpace(p.ImageFileName) ? null : $"/api/images/file?name={Uri.EscapeDataString(p.ImageFileName)}"
    };

    // แถวสินค้า + ค่าช่องเพิ่มเอง (cf: { CF12: "..." })
    private static object MergeCf(object row, Dictionary<string, string> cf)
    {
        var d = System.Text.Json.JsonSerializer.SerializeToElement(row, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
        var m = d.EnumerateObject().ToDictionary(p => p.Name, p => (object)p.Value);
        m["cf"] = cf ?? new Dictionary<string, string>();
        return m;
    }

    // CUSTOMER filter (typeahead box above the table) - empty = every customer
    private static List<ProductControlModel> ByCustomer(List<ProductControlModel> list, string customer) =>
        string.IsNullOrWhiteSpace(customer) ? list
            : list.Where(p => string.Equals((p.Customer ?? "").Trim(), customer.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();

    private static string Short(List<string> list, int max) =>
        list.Count <= max ? string.Join("\n", list) : string.Join("\n", list.Take(max)) + $"\n+{list.Count - max:N0}";

    [HttpGet]
    public IActionResult List([FromQuery] string key, [FromQuery] int? stkId, [FromQuery] int skip = 0, [FromQuery] int take = 100, [FromQuery] bool edp = false, [FromQuery] string group = null, [FromQuery] string customer = null)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        if (StockDenied(stkId) is { } denied) return denied;
        var layout = LayoutOf(new ProductControlLayoutService().GetAll(), stkId);
        // ไม่มีคำค้นหา = รายการทั้งคลังใช้ร่วมกันทุกคน (โหลดจากฐานใหม่เมื่อข้อมูลเปลี่ยนหรือครบ 30 วินาที)
        var all = string.IsNullOrWhiteSpace(key)
            ? LiveCache.Get($"products:{stkId}", TimeSpan.FromSeconds(30), () => _svc.GetInventoryForQR(null, stkId))
            : _svc.GetInventoryForQR(key.Trim(), stkId);
        all = ByCustomer(all, customer);
        // 🏭 FILTER EDP: เฉพาะชิ้นงานที่ระบบ EDP ใช้ (มีค่า PCS/HG หรือ HG QTY ใน STORE-FG / STORE-WIP)
        if (edp && DbSchema.HasEdp)
        {
            var ids = new EdpService().PartIds();
            all = all.Where(p => ids.Contains(p.PtId)).ToList();
        }
        // หัวกลุ่มของทุกรายการ -> เรียงตามกลุ่มก่อนแบ่งหน้า (กลุ่มเดียวกันไม่กระจายข้ามหน้า) + จำนวนต่อกลุ่มทั้งหมด
        string GroupOf(ProductControlModel p)
        {
            if (layout.GroupBy == "NONE") return "";
            string g = layout.GroupBy == "CUSTOMER" ? p.Customer : layout.GroupBy == "SUPPLIER" ? p.CustomerCode : p.Category;
            return string.IsNullOrWhiteSpace(g) ? "-" : g.Trim();
        }
        var ordered = all.Select(p => (p, g: GroupOf(p))).OrderBy(x => x.g, StringComparer.OrdinalIgnoreCase).ToList();
        var groupCounts = ordered.GroupBy(x => x.g).ToDictionary(x => x.Key, x => x.Count());
        // FILTER GROUP (นนท์ 2026-12-01): one group only, still paged here · counts above stay for every group
        if (!string.IsNullOrWhiteSpace(group)) ordered = ordered.Where(x => string.Equals(x.g, group.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        var rows = ordered.Skip(Math.Max(0, skip)).Take(Math.Clamp(take, 1, 100000)).Select(x => x.p).ToList();
        // ข้อมูลเสริม (ProductControlViewModel.Decorate): หัวกลุ่ม + Coil ในคลัง
        var stock = stkId.HasValue ? _stocks.GetStock(stkId.Value) : null;
        int? coilStk = stock != null && stock.ShowCoilRows && DbSchema.HasCoilRegister ? stock.StkId : null;
        bool needCoils = coilStk.HasValue || layout.Columns.Contains("MOTHER") || layout.Columns.Contains("COILNO");
        var coils = needCoils ? new ProductControlLayoutService().GetCoils(stkId) : null;
        var masters = new Dictionary<int, int>();
        var strokes = DbSchema.HasPartStroke && (layout.Columns.Contains("STROKE") || layout.Columns.Contains("STROKEPCS")) ? _svc.GetStrokes(rows.Select(r => r.PtId)) : null;
        foreach (var p in rows)
        {
            if (strokes != null && strokes.TryGetValue(p.PtId, out var sk)) { p.Stroke = sk.Stroke; p.StrokePcs = sk.Pcs; }
            p.GroupKey = GroupOf(p) is { Length: > 0 } g ? g : "-";
            if (coils != null && coils.TryGetValue(p.PtId, out var c))
            {
                p.MotherCoil = Short(c.Mothers, 3);
                p.CoilNo = c.Coils.Count == 0 ? "" : $"{c.Coils.Count:N0} COIL\n" + Short(c.Coils, 2);
                p.CoilCount = coilStk.HasValue ? c.Coils.Count : 0;
                masters[p.PtId] = c.Mothers.Count;
            }
        }
        // 🏭 FILTER EDP: ตารางแบบหน้า Product Control ของ EDP Systems (.exe) -> ค่าของ EDP ส่งเป็นคอลัมน์ EDP_* ทุกแถว
        if (edp && DbSchema.HasEdp)
        {
            var info = new EdpService().PartInfo(rows.Select(p => p.PtId));
            string N(decimal? v) => v == null ? "" : v.Value.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);
            return Ok(new
            {
                total = ordered.Count, layout, coilStkId = coilStk, groups = groupCounts,
                rows = rows.Select(p =>
                {
                    info.TryGetValue(p.PtId, out var x);
                    var cf = new Dictionary<string, string>
                    {
                        ["EDP_HGTYPE"] = x?.HG_TYPE ?? "", ["EDP_PCSHG"] = x?.PCS_HG?.ToString() ?? "", ["EDP_QTYHG"] = x?.QTY_HG?.ToString() ?? "",
                        ["EDP_CT"] = N(x?.STD_CT), ["EDP_STD"] = N(x?.STD_TIME_HG), ["EDP_WT"] = N(x?.STD_WT),
                    };
                    return MergeCf(Row(p, masters.TryGetValue(p.PtId, out int n) ? n : 0), cf);
                })
            });
        }
        // ➕ ช่องกรอกเพิ่มเองที่อยู่ในคอลัมน์ของตาราง
        var cfIds = layout.Columns.Where(CustomFields.IsKey).Select(CustomFields.IdOf).ToList();
        if (cfIds.Count == 0)
            return Ok(new { total = ordered.Count, layout, coilStkId = coilStk, groups = groupCounts, rows = rows.Select(p => Row(p, masters.TryGetValue(p.PtId, out int n) ? n : 0)) });
        var cfVals = new CustomFieldService().GetValues(rows.Select(p => p.PtId), cfIds);
        // ค่าที่แสดง: ตัวเลข + หน่วย (12 KG)
        var cfDefs = new CustomFieldService().GetDefs().ToDictionary(d => d.FieldId);
        string cfShow(int id, string v) => cfDefs.TryGetValue(id, out var d) ? d.Display(v) : v;
        return Ok(new
        {
            total = ordered.Count, layout, coilStkId = coilStk, groups = groupCounts,
            rows = rows.Select(p => new { p = Row(p, masters.TryGetValue(p.PtId, out int n) ? n : 0), cf = cfVals.TryGetValue(p.PtId, out var v) ? v.ToDictionary(x => CustomFields.KeyOf(x.Key), x => cfShow(x.Key, x.Value)) : null })
                       .Select(x => MergeCf(x.p, x.cf))
        });
    }

    // Search-box suggestions (any visible column, prefix first): [{ text, kind, sub }] max 10. stkId empty = all stocks
    [HttpGet("suggest")]
    public IActionResult Suggest([FromQuery] string q, [FromQuery] int? stkId)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        if (StockDenied(stkId) is { } denied) return denied;
        var st = stkId.HasValue ? _stocks.GetStock(stkId.Value) : null;
        return Ok(PartSuggest.ForProducts((q ?? "").Trim(), st?.StkId, st?.IsMain == true).Select(x => new { text = x.Text, kind = x.Kind, sub = x.Sub }));
    }

    // VIEW / EDIT สินค้า: คลังที่สินค้าอยู่ + Coil ในคลังตอนนี้ (แสดงอย่างเดียว)
    [HttpGet("{ptId:int}/detail")]
    public IActionResult Detail(int ptId, [FromQuery] string code, [FromQuery] int? stkId)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        if (stkId.HasValue && StockDenied(stkId) is { } denied) return denied;   // 🔒 เหมือน List: ดูได้เฉพาะคลังที่มีสิทธิ์
        var ids = _svc.GetPartStockIds(code ?? "", ptId);
        string coilText = null;
        var map = new ProductControlLayoutService().GetCoils(stkId, ptId);
        if (map.TryGetValue(ptId, out var c) && c.Coils.Count > 0)
            coilText = $"🧲 IN STOCK NOW: {c.Coils.Count:N0} COIL  •  NUMBER COIL {string.Join(", ", c.Coils.Take(8))}{(c.Coils.Count > 8 ? " ..." : "")}" +
                       (c.Mothers.Count > 0 ? $"  •  MASTER COIL {string.Join(", ", c.Mothers.Take(5))}{(c.Mothers.Count > 5 ? " ..." : "")}" : "");
        decimal? weight = DbSchema.HasPartWeight ? _svc.GetPartWeight(ptId) : null;
        string steelForm = DbSchema.HasSteelForm && _svc.GetSteelForms().TryGetValue(ptId, out var sf) ? sf : null;
        var cf = new CustomFieldService().GetValues(new[] { ptId }).TryGetValue(ptId, out var cv) ? cv.ToDictionary(x => CustomFields.KeyOf(x.Key), x => x.Value) : new Dictionary<string, string>();
        string unit = DbSchema.HasPartUnit ? _svc.GetPartUnit(ptId) : null;
        var stroke = _svc.GetStrokes(new[] { ptId }).TryGetValue(ptId, out var sk) ? sk : default;
        return Ok(new { stockIds = ids, coilText, partWeight = weight, steelForm, unit, cf, stroke = stroke.Stroke, strokePcs = stroke.Pcs });
    }

    [HttpGet("{ptId:int}/coils")]
    public IActionResult Coils(int ptId, [FromQuery] int stkId)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        if (StockDenied(stkId) is { } denied) return denied;
        return Ok(new CoilService().GetCoilRows(stkId, ptId).Select(c => new { c.CoilId, c.IsMother, c.No, c.CoilNo, c.MotherCoil, c.WeightKG, ton = c.WeightKG / 1000m, received = c.DateText }));
    }

    // ✏️ แก้ / 🗑 ลบ Coil ที่ลงผิด · เปลี่ยนชื่อ Master Coil (สิทธิ์ EDIT / DEL ของ ProductControl) - ทุกครั้งลง Activity Log ค่าเดิม -> ค่าใหม่
    public sealed record CoilEdit(string CoilNo, string MasterCoil, string WeightKg);
    public sealed record MasterRename(int StkId, string From, string To);

    [HttpPut("coils/{coilId:int}")]
    public IActionResult EditCoil(int coilId, [FromBody] CoilEdit req)
    {
        if (Me?.CanEditProduct != true) return Deny("คุณไม่มีสิทธิ์แก้ไขสินค้า / Coil");
        if (!Qty.TryParse((req?.WeightKg ?? "").Replace(",", "").Trim(), out decimal kg) || kg <= 0) return Fail("กรุณากรอกน้ำหนัก (KG) เป็นตัวเลขมากกว่า 0");
        try
        {
            string log = new CoilService().EditCoil(coilId, req.CoilNo, req.MasterCoil, kg, _stocks.GetStocks(), Uid);
            LogService.WriteLog(Uid, "EDIT_COIL", log, (req.CoilNo ?? "").Trim());
            return Ok(new { message = "แก้ไข Coil แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "แก้ไข Coil ไม่สำเร็จ"); }
    }

    [HttpPost("coils/{coilId:int}/delete")]
    public IActionResult DeleteCoil(int coilId)
    {
        if (Me?.CanDeleteProduct != true) return Deny("คุณไม่มีสิทธิ์ลบ Coil");
        try
        {
            string log = new CoilService().DeleteCoil(coilId, _stocks.GetStocks());
            LogService.WriteLog(Uid, "DELETE_COIL", log, "");
            return Ok(new { message = "ลบ Coil แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ลบ Coil ไม่สำเร็จ"); }
    }

    [HttpPost("{ptId:int}/coils/master")]
    public IActionResult RenameMaster(int ptId, [FromBody] MasterRename req)
    {
        if (Me?.CanEditProduct != true) return Deny("คุณไม่มีสิทธิ์แก้ไขสินค้า / Coil");
        try
        {
            var r = new CoilService().RenameMaster(req.StkId, ptId, req.From, req.To, _stocks.GetStocks());
            LogService.WriteLog(Uid, "EDIT_COIL", $"{r.Stock} | MASTER: {req.From?.Trim()}->{req.To?.Trim()} | {r.Count} coil(s)", "");
            return Ok(new { message = $"เปลี่ยนชื่อ MASTER COIL แล้ว ({r.Count} Coil)" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "เปลี่ยนชื่อ MASTER COIL ไม่สำเร็จ"); }
    }

    // 🔒 สิทธิ์ต่อคลัง -----------------------------------------------------------
    // Product Control (Master Data) uses its own permission only, never each stock's Store (Max-Min) permission
    private bool PcView(StockModel s) => s != null && Me?.CanViewProductControl == true;
    private bool PcAdd(StockModel s) => s != null && (Me?.CanAddProduct == true || Me?.CanApproveScan == true);
    private bool PcEdit(StockModel s) => s != null && Me?.CanEditProduct == true;
    private bool PcDelete(StockModel s) => s != null && Me?.CanDeleteProduct == true;
    // ดูคลังที่ไม่มีสิทธิ์ / ALL STOCKS ทั้งที่ไม่มีสิทธิ์ทุกคลัง = ไม่ได้
    private IActionResult StockDenied(int? stkId)
    {
        var all = _stocks.GetStocks();
        if (stkId.HasValue) return PcView(all.FirstOrDefault(s => s.StkId == stkId.Value)) ? null : Deny("คุณไม่มีสิทธิ์ดูคลังนี้");
        return all.All(s => PcView(s)) ? null : Deny("กรุณาเลือกคลังที่มีสิทธิ์ดู");
    }

    // คลังที่ไม่มีสิทธิ์ติ๊ก (ลงทะเบียน = ADD/EDIT ของคลัง · แก้ไข = EDIT ของคลัง) -> คงค่าเดิมของสินค้าไว้ ไม่ให้เปลี่ยน
    private void ClampStocks(ProductForm f, List<StockModel> stocks, int ptId, bool isEdit)
    {
        var cur = ptId > 0 ? _svc.GetPartStockIds(f.OldCode ?? f.PartCode ?? "", ptId) : new List<int>();
        bool curMain = ptId > 0 && _svc.GetInventoryForQR(f.OldCode ?? f.PartCode ?? "", null).FirstOrDefault(x => x.PtId == ptId)?.IsShowMain == true;
        var others = new HashSet<int>(f.OtherStockIds ?? new());
        foreach (var s in stocks)
        {
            bool may = isEdit ? PcEdit(s) : PcAdd(s);
            if (may) continue;
            if (s.IsMain) f.InMain = curMain;
            else if (cur.Contains(s.StkId)) others.Add(s.StkId);
            else others.Remove(s.StkId);
        }
        f.OtherStockIds = others.ToList();
    }

    // แก้ไข / ซ่อน: ต้องมีสิทธิ์ EDIT อย่างน้อย 1 คลังที่สินค้าอยู่ · ลบ: ต้องมีสิทธิ์ DEL ทุกคลังที่สินค้าอยู่
    private List<StockModel> StocksOf(string code, int ptId)
    {
        var stocks = _stocks.GetStocks();
        var ids = _svc.GetPartStockIds(code ?? "", ptId);
        bool main = _svc.GetInventoryForQR(code ?? "", null).FirstOrDefault(x => x.PtId == ptId)?.IsShowMain == true;
        return stocks.Where(s => ids.Contains(s.StkId) || (s.IsMain && main)).ToList();
    }

    // ---------------------------------------------------------------- ลงทะเบียน / แก้ไข
    public sealed class ProductForm
    {
        public string Supplier { get; set; }
        public string Category { get; set; }
        public string PartCode { get; set; }
        public string PartName { get; set; }
        public string PackSize { get; set; }
        public string Bin { get; set; }
        public string QrCode { get; set; }
        public string Customer { get; set; }
        public string PartA { get; set; }
        public string PartB { get; set; }
        public string PartNo { get; set; }
        public string Model { get; set; }
        public string ImageFileName { get; set; }
        public bool InMain { get; set; }
        public List<int> OtherStockIds { get; set; } = new();
        public string CoilNo { get; set; }
        public string MasterCoil { get; set; }
        public string CoilKg { get; set; }
        public string PartWeight { get; set; }   // null = ไม่ได้แสดงช่องนี้ (ไม่แก้ค่าเดิม) / "" = ล้าง
        public string SteelForm { get; set; }    // M / S / C · null = not on the form (keep) / "" = clear
        public string Stroke { get; set; }       // press strokes (positive integer) · null = not on the form (keep) / "" = clear
        public string StrokePcs { get; set; }    // pieces made by Stroke strokes (positive integer) · same rules
        public string Unit { get; set; }         // KG / TON / SHEET / PCS · null = not on the form (keep) / "" = clear
        public int? FilterStkId { get; set; }
        public string OldCode { get; set; }
        public Dictionary<string, string> Cf { get; set; }   // ➕ ช่องกรอกเพิ่มเอง { "CF12": "ค่า" } - ไม่ส่ง = ไม่แตะ
    }

    private ProductControlModel ModelOf(ProductForm f)
    {
        string code = (f.PartCode ?? "").Trim();
        return new ProductControlModel
        {
            CustomerCode = (f.Supplier ?? "").Trim(), Category = (f.Category ?? "").Trim(), PartCode = code, PartACode = code,
            PartName = (f.PartName ?? "").Trim(), PackSize = (f.PackSize ?? "").Trim(), Location = (f.Bin ?? "").Trim(), QRCodeData = (f.QrCode ?? "").Trim(),
            Customer = (f.Customer ?? "").Trim(), PartA = (f.PartA ?? "").Trim(), PartB = (f.PartB ?? "").Trim(), PartNo = (f.PartNo ?? "").Trim(),
            Model = (f.Model ?? "").Trim(), ImageFileName = f.ImageFileName
        };
    }

    // ตรวจ Coil ที่กรอก (ProductControlView.ValidateCoil): ไม่กรอก = ไม่เพิ่ม / กรอกไม่ครบหรือผิด = แจ้ง
    private string ValidateCoil(ProductForm f, List<StockModel> stocks, out (string No, string Master, decimal Kg, StockModel Stock, bool Ref)? coil)
    {
        coil = null;
        string no = (f.CoilNo ?? "").Trim(), master = (f.MasterCoil ?? "").Trim(), kgText = (f.CoilKg ?? "").Replace(",", "").Trim();
        if (no.Length == 0 && master.Length == 0 && kgText.Length == 0) return null;
        if (!DbSchema.HasCoilRegister) return "ฐานข้อมูลยังไม่รองรับทะเบียน Coil";
        // กรอกแค่ MASTER COIL = รับ Master ทั้งม้วน (เลข Coil = เลข Master) - เดิมไม่ให้บันทึกถ้าไม่มี NUMBER COIL
        bool masterOnly = no.Length == 0 && master.Length > 0;
        if (masterOnly) { no = master; master = ""; }
        if (no.Length == 0) return "กรุณากรอก NUMBER COIL (เลข Coil ลูก) หรือ MASTER COIL";
        decimal kg = 0; // blank = 0 (weight comes from the scan / ERP import)
        if (kgText.Length > 0 && (!Qty.TryParse(kgText, out kg) || kg < 0)) return "COIL WEIGHT (KG) ต้องเป็นตัวเลข";
        var ticked = stocks.Where(s => s.CountCoil && ((s.IsMain && f.InMain) || f.OtherStockIds.Contains(s.StkId))).ToList();
        var stock = ticked.FirstOrDefault(s => s.StkId == f.FilterStkId) ?? ticked.FirstOrDefault();
        if (stock == null) return "กรุณาติ๊กคลังที่นับ Coil (เช่น STOCK-MAT / STOCK-PANTA / STOCK-MSH) ในช่อง STOCK\nเพื่อรับ Coil " + no + " เข้าคลังนั้น";
        string where = _svc.CoilInStock(no);
        // Master Coil kept in another stock (e.g. STORE-PANTA) = reference for auto-cut when its child coils are scanned into this stock
        if (where != null && masterOnly && !string.Equals(where, stock.Code, StringComparison.OrdinalIgnoreCase)) { coil = (no, null, 0, stock, true); return null; }
        if (where != null) return $"Coil {no} อยู่ในคลัง {where} แล้ว - ไม่เพิ่มซ้ำ";
        coil = (no, master.Length == 0 ? null : master, kg, stock, false);
        return null;
    }

    // หลังบันทึก: คลังของสินค้า + Coil ที่กรอก -> ข้อความแจ้งผล
    private List<string> AfterSave(ProductControlModel m, ProductForm f, int ptId, (string No, string Master, decimal Kg, StockModel Stock, bool Ref)? coil)
    {
        var notes = new List<string>();
        var blocked = _svc.SyncPartStocks(m.PartACode, f.InMain, f.OtherStockIds ?? new(), ptId);
        if (f.Cf is { Count: > 0 } && ptId > 0 && CustomFieldService.Ready)
        {
            var vals = f.Cf.Where(kv => CustomFields.IsKey(kv.Key)).ToDictionary(kv => CustomFields.IdOf(kv.Key), kv => kv.Value ?? "");
            try
            {
                var changed = new CustomFieldService().SaveValues(ptId, vals, Uid);
                if (changed.Count > 0) LogService.WriteLog(Uid, "EDIT_PART_FIELDS", $" | Custom fields : {string.Join("  |  ", changed)}", m.PartACode);
            }
            catch (InvalidOperationException ex) { notes.Add("⚠ " + ex.Message); }
        }
        if ((f.Stroke != null || f.StrokePcs != null) && ptId > 0 && DbSchema.HasPartStroke)
        {
            int? Pos(string v) => int.TryParse((v ?? "").Trim(), out int x) && x > 0 ? x : null;
            var old = _svc.GetStrokes(new[] { ptId }).TryGetValue(ptId, out var o) ? o : default;
            int? ns = f.Stroke != null ? Pos(f.Stroke) : old.Stroke, np = f.StrokePcs != null ? Pos(f.StrokePcs) : old.Pcs;
            if (ns != old.Stroke || np != old.Pcs)
            {
                _svc.SetStroke(ptId, ns, np);
                LogService.WriteLog(Uid, "EDIT_PART_FIELDS", $" | STROKE: {old.Stroke}->{ns}  |  STROKE PCS: {old.Pcs}->{np}", m.PartACode);
            }
        }
        if (f.PartWeight != null && ptId > 0 && DbSchema.HasPartWeight)
            _svc.SetPartWeight(ptId, Qty.TryParse(f.PartWeight.Replace(",", "").Trim(), out decimal w) && w > 0 ? w : null);
        if (f.SteelForm != null && ptId > 0 && DbSchema.HasSteelForm)
        {
            string nf = string.IsNullOrWhiteSpace(f.SteelForm) ? null : f.SteelForm.Trim().ToUpperInvariant();
            if (nf == null || ProductControlService.SteelForms.ContainsKey(nf))
            {
                string of = _svc.SetSteelForm(ptId, nf);
                if (of != nf) { LogService.WriteLog(Uid, "EDIT_PART", $" | STEEL TYPE: {of ?? "-"}->{nf ?? "-"}", m.PartACode); }
            }
            else notes.Add("⚠ STEEL TYPE ต้องเป็น COIL (M) / SLIT (S) / SHEET (C) - ไม่ได้บันทึกประเภทเหล็ก");
        }
        if (f.Unit != null && ptId > 0 && DbSchema.HasPartUnit)
        {
            string nu = string.IsNullOrWhiteSpace(f.Unit) ? null : f.Unit.Trim().ToUpperInvariant();
            if (nu == null || ProductControlService.PartUnits.Contains(nu))
            {
                string ou = _svc.SetPartUnit(ptId, nu);
                if (ou != nu) LogService.WriteLog(Uid, "EDIT_PART", $" | UNIT: {ou ?? "-"}->{nu ?? "-"}", m.PartACode);
            }
            else notes.Add("⚠ UNIT ต้องเป็น KG / TON / SHEET / PCS - ไม่ได้บันทึกหน่วย");
        }
        if (blocked.Count > 0)
            notes.Add($"⚠ ไม่สามารถเอาสินค้า {m.PartACode} ออกจากคลังต่อไปนี้ได้ เพราะยังมียอดคงเหลือ\n• {string.Join("\n• ", blocked)}\nกรุณาโอนย้ายหรือตัดยอดให้เป็น 0 ก่อน");
        if (coil is { Ref: true } rc && ptId > 0)
        {
            int n = new DeductMissService().LinkByMaster(ptId, rc.Stock.StkId, null, rc.No);
            LogService.WriteLog(Uid, "LINK_MASTER_COIL", $"{rc.Stock.Code} | {m.PartCode} | Master {rc.No} (ref) | linked {n} NOT DEDUCTED label(s)", m.PartCode);
            notes.Add($"Master Coil {rc.No} อยู่ในคลังต้นทางแล้ว → ใช้อ้างอิงตัดอัตโนมัติ เมื่อสแกน Coil ลูกเข้า {rc.Stock.Code}" + (n > 0 ? $"\nผูกป้ายค้างใน NOT DEDUCTED ให้ {n} รายการ" : ""));
            return notes;
        }
        if (coil != null && ptId > 0)
        {
            var c = coil.Value;
            try
            {
                // 🧲 Coil นี้ค้างอยู่ใน NOT DEDUCTED (สแกนแล้วยังไม่รับเข้า) = รับเข้าตามรายการนั้น + ตัดคลังต้นทาง (เช่น STOCK-PANTA) แทนการเพิ่มเฉยๆ
                if (TakePendingCoil(ptId, c.Stock, c.No, c.Master, c.Kg) is { } took) { notes.Add(took); return notes; }
                _svc.AddCoil(ptId, c.Stock, c.No, c.Master, c.Kg, Uid);
                LogService.WriteLog(Uid, "ADD_COIL", $"{c.Stock.Code} | {m.PartCode} | Coil {c.No} | Master {c.Master ?? "-"} | {Qty.Plain(c.Kg)} KG", m.PartCode);
                notes.Add($"เพิ่ม Coil {c.No} ({Qty.Plain(c.Kg)} KG) เข้า {c.Stock.Code} แล้ว");
            }
            catch (Exception ex) { notes.Add($"⚠ บันทึกสินค้าแล้ว แต่เพิ่ม Coil {c.No} ไม่สำเร็จ\n{SafeMessage(ex)}"); }
        }
        return notes;
    }

    private string TakePendingCoil(int ptId, StockModel stock, string coilNo, string master, decimal kg)
    {
        if (!DbSchema.HasMissStatus) return null;
        var svc = new DeductMissService();
        var miss = svc.GetRows(coilNo, new DateTime(2000, 1, 1), DateTime.Today)
                      .FirstOrDefault(r => r.IsPending && string.Equals(r.CoilNo, coilNo, StringComparison.OrdinalIgnoreCase));
        if (miss == null) return null;
        if (miss.StockId != stock.StkId) { svc.MoveTarget(miss.MissId, stock.StkId); miss.StockId = stock.StkId; miss.StockCode = stock.Code; }
        if (!string.IsNullOrWhiteSpace(master)) miss.MotherCoil = master.Trim();
        if (kg <= 0) kg = miss.LabelQty;
        var a = svc.Receive(miss, ptId, kg, Uid, "REGISTERED");
        if (!a.Ok) return $"⚠ บันทึกสินค้าแล้ว แต่รับ Coil {coilNo} จาก NOT DEDUCTED ไม่สำเร็จ\n{a.Message}";
        var d = a.Deduct;
        LogService.WriteLog(Uid, "ADD_COIL", $"{stock.Code} | Coil {coilNo} | Master {miss.MotherCoil} | {Qty.Plain(kg)} KG | from NOT DEDUCTED | cut {d?.SourceCode} {Qty.Plain(d?.Deducted ?? 0)}", coilNo);
        return $"เพิ่ม Coil {coilNo} ({Qty.Plain(kg)} KG) เข้า {stock.Code} แล้ว\nพบป้ายค้างใน NOT DEDUCTED → " +
               (d != null && d.Deducted > 0 ? $"ตัด {d.SourceCode} {Qty.Plain(d.Deducted)} KG ({d.SourcePartCode} เหลือ {Qty.Plain(d.SourceAfter)}) ให้แล้ว" : $"ยังตัด {miss.SourceCode} ไม่ได้ (ไม่มี Master Coil {miss.MotherCoil})");
    }

    // 📋 หลังเพิ่ม / แก้สินค้า: ผูกป้าย NO PD CODE ที่ตรงกับสินค้านี้ แล้วบอกว่ายังค้างกี่ป้าย (ตัดได้ครบกี่ป้าย) -> หน้าเว็บถามว่าจะตัดคลังต้นทางเลยไหม
    private object DeductFollowUp(int ptId)
    {
        if (!DbSchema.HasMissStatus || ptId <= 0) return null;
        try
        {
            var svc = new DeductMissService();
            svc.Relink(force: true);
            var p = svc.PendingFor(ptId);
            return p.Count == 0 ? null : new { count = p.Count, ready = p.Ready, readyKg = p.ReadyKg, source = p.Source, target = p.Target, canApprove = Me?.CanApproveScan == true };
        }
        catch { return null; }
    }

    private static string CheckForm(ProductForm f, List<StockModel> stocks)
    {
        if (string.IsNullOrWhiteSpace(f.PartCode)) f.PartCode = "-";   // no PRODUCT CODE = "-" (นนท์ 2026-12-01), told apart by PART A / PART B / PART NO
        string ps = (f.PackSize ?? "").Trim();
        if (ps.Length > 0 && !ps.All(char.IsDigit)) return "PACKSIZE ต้องเป็นตัวเลขเท่านั้นครับ";
        foreach (var (v, n) in new[] { (f.Stroke, "STROKE"), (f.StrokePcs, "STROKE PCS") })
            if (!string.IsNullOrWhiteSpace(v) && !(int.TryParse(v.Trim(), out int sv) && sv > 0)) return $"{n} ต้องเป็นจำนวนเต็มบวกครับ";
        if (stocks.Count > 0 && !f.InMain && (f.OtherStockIds == null || f.OtherStockIds.Count == 0)) return "กรุณาเลือกคลัง (STOCK) อย่างน้อย 1 คลังครับ";
        return null;
    }

    [HttpPost]
    public async Task<IActionResult> Register([FromBody] ProductForm f)
    {
        if (Me?.CanAddProduct != true && Me?.CanApproveScan != true) return Deny("คุณไม่มีสิทธิ์ลงทะเบียนสินค้า");
        var stocks = _stocks.GetStocks();
        if (Me.CanApproveScan != true && !stocks.Any(s => PcAdd(s))) return Deny("คุณไม่มีสิทธิ์เพิ่มสินค้าในคลังใดเลย");
        if (Me.CanAddProduct) ClampStocks(f, stocks, 0, false);
        if (CheckForm(f, stocks) is { } err) return Fail(err);
        if (ValidateCoil(f, stocks, out var coil) is { } cerr) return Fail(cerr);
        var m = ModelOf(f);
        int psz = int.TryParse(m.PackSize, out int p) ? p : 0;
        if (await _svc.CheckDuplicateCodeAsync(m.PartACode, m.PartA, 0, m.PartB, m.PartNo))
        {
            int dupId = _svc.FindPartId(m.PartACode, m.PartA, m.PartB, m.PartNo);
            var have = StocksOf(m.PartACode, dupId);
            var want = stocks.Where(s => (s.IsMain && f.InMain) || (f.OtherStockIds ?? new()).Contains(s.StkId)).ToList();
            var add = want.Where(s => !have.Any(h => h.StkId == s.StkId)).ToList();
            if (dupId <= 0 || (add.Count == 0 && coil == null))
                return Fail($"มีสินค้า PRODUCT CODE {m.PartACode} นี้ในคลัง {string.Join(", ", have.Select(s => s.Code))} แล้วครับ" + (have.Count > 0 ? "\nค้นหาในคลังนั้นแล้วกด EDIT เพื่อแก้ไข" : ""));
            foreach (var s in want) _svc.ShowInStock(dupId, s);
            LogService.WriteLog(Uid, "ADD_PART_TO_STOCK", $"{m.PartACode} existing part added to {string.Join(", ", want.Select(s => s.Code))} (was in {string.Join(", ", have.Select(s => s.Code))})", m.PartACode);
            // keep every stock it already had, never overwrite its details / custom fields / weight from this form
            f.InMain = f.InMain || have.Any(s => s.IsMain);
            f.OtherStockIds = (f.OtherStockIds ?? new()).Union(have.Where(s => !s.IsMain).Select(s => s.StkId)).ToList();
            f.Cf = null; f.PartWeight = null; f.SteelForm = null; f.Unit = null; f.Stroke = null; f.StrokePcs = null;
            var dn = AfterSave(m, f, dupId, coil);
            return Ok(new { ptId = dupId, partCode = m.PartCode, message = $"มีสินค้า {m.PartACode} อยู่แล้ว → เพิ่มเข้าคลัง {string.Join(", ", want.Select(s => s.Code))} ให้แล้ว (ข้อมูลเดิมไม่เปลี่ยน)" + (dn.Count > 0 ? "\n\n" + string.Join("\n\n", dn) : ""), deduct = DeductFollowUp(dupId) });
        }
        try
        {
            string fullDetail = $"SUPPLIER: {m.CustomerCode}  | CAT: {m.Category}  | PDCODE : {m.PartCode}  | BIN: {m.Location}  | PDNAME: {m.PartName}  | PZ : {psz}";
            LogService.WriteLog(Uid, "REGISTER_PART", $"Registered New Part: {fullDetail}", m.PartACode);
            int newId = await _svc.InsertNewPartAsync(m.PartCode, m.PartName, psz, m.QRCodeData, 0, 0, m.Category, m.ImageFileName,
                                                      m.CustomerCode, m.Location, m.Customer, m.PartA, m.PartNo, m.Model, m.PartB);
            if (newId <= 0) return Fail("ฐานข้อมูลปฏิเสธการบันทึกข้อมูล กรุณาตรวจสอบการกรอกข้อมูลให้ครบถ้วน");
            var notes = AfterSave(m, f, newId, coil);
            return Ok(new { ptId = newId, partCode = m.PartCode, message = "ลงทะเบียนสินค้าใหม่เรียบร้อยแล้ว!" + (notes.Count > 0 ? "\n\n" + string.Join("\n\n", notes) : ""), deduct = DeductFollowUp(newId) });
        }
        catch (Exception ex) { return Fail(ex, "ลงทะเบียนสินค้าใหม่ไม่สำเร็จ"); }
    }

    [HttpPut("{ptId:int}")]
    public async Task<IActionResult> Update(int ptId, [FromBody] ProductForm f)
    {
        if (ptId <= 0) return BadRequest(new { message = "ไม่พบสินค้า" }); // never fall back to PartCode ('-' is shared by many STORE-WIP items)
        if (Me?.CanEditProduct != true) return Deny("คุณไม่มีสิทธิ์แก้ไขสินค้า");
        var stocks = _stocks.GetStocks();
        var inStocks = StocksOf(f.OldCode ?? f.PartCode, ptId);
        if (inStocks.Count > 0 && !inStocks.Any(s => PcEdit(s))) return Deny("คุณไม่มีสิทธิ์แก้ไขสินค้าในคลังของสินค้านี้");
        ClampStocks(f, stocks, ptId, true);
        if (CheckForm(f, stocks) is { } err) return Fail(err);
        if (ValidateCoil(f, stocks, out var coil) is { } cerr) return Fail(cerr);
        var m = ModelOf(f);
        m.PtId = ptId;
        if (await _svc.CheckDuplicateCodeAsync(m.PartACode, m.PartA, ptId, m.PartB, m.PartNo))
            return Fail($"ไม่สามารถบันทึกได้ เนื่องจากมีสินค้า PRODUCT CODE {m.PartACode} + PART A {m.PartA} + PART B {m.PartB} นี้ในระบบแล้วครับ");
        var old = _svc.GetInventoryForQR(f.OldCode ?? m.PartCode, null).FirstOrDefault(x => x.PtId == ptId);
        string changeLog = old == null ? null : Diff(old, m);
        LogService.WriteLog(Uid, "EDIT_PART", $" | Edited Details : {changeLog ?? "No changes detected"}", m.PartACode);
        int psz = int.TryParse(m.PackSize, out int p) ? p : 0;
        try
        {
            bool ok = await _svc.UpdateExistingPartAsync(f.OldCode ?? old?.PartACode ?? m.PartACode, m.PartACode, m.PartCode, m.PartName, psz, m.QRCodeData, m.Category, Uid,
                                                         m.ImageFileName, m.CustomerCode, m.Location, m.Customer, m.PartA, m.PartNo, m.Model, ptId, m.PartB);
            if (!ok) return Fail("อัปเดตข้อมูลไม่สำเร็จ");
            var notes = AfterSave(m, f, ptId, coil);
            return Ok(new { ptId, message = "แก้ไขข้อมูลเรียบร้อยแล้ว!" + (notes.Count > 0 ? "\n\n" + string.Join("\n\n", notes) : ""), deduct = DeductFollowUp(ptId) });
        }
        catch (Exception ex) { return Fail(ex, "อัปเดตข้อมูลไม่สำเร็จ"); }
    }

    private static string Diff(ProductControlModel o, ProductControlModel n)
    {
        var d = new List<string>();
        if (o.PartCode != n.PartCode) d.Add($"PDCODE: {o.PartCode}->{n.PartCode}");
        if (o.PartName != n.PartName) d.Add($"PTNAME: {o.PartName}->{n.PartName}");
        if (o.PackSize != n.PackSize) d.Add($"PZ: {o.PackSize}->{n.PackSize}");
        if (o.Category != n.Category) d.Add($"CAT: {o.Category}->{n.Category}");
        if (o.CustomerCode != n.CustomerCode) d.Add($"SUPPLIER: {o.CustomerCode}->{n.CustomerCode}");
        if (o.Location != n.Location) d.Add($"BIN: {o.Location}->{n.Location}");
        if ((o.Customer ?? "") != (n.Customer ?? "")) d.Add($"CUSTOMER: {o.Customer}->{n.Customer}");
        if ((o.PartA ?? "") != (n.PartA ?? "")) d.Add($"PART A: {o.PartA}->{n.PartA}");
        if ((o.PartB ?? "") != (n.PartB ?? "")) d.Add($"PART B: {o.PartB}->{n.PartB}");
        if ((o.PartNo ?? "") != (n.PartNo ?? "")) d.Add($"PART NO: {o.PartNo}->{n.PartNo}");
        if ((o.Model ?? "") != (n.Model ?? "")) d.Add($"MODEL: {o.Model}->{n.Model}");
        if (o.QRCodeData != n.QRCodeData) d.Add($"QR: {o.QRCodeData}->{n.QRCodeData}");
        return d.Count > 0 ? string.Join("  |  ", d) : null;
    }

    public sealed record ToggleRequest(string PartCode, string PartName, bool Show, int? StkId);

    [HttpPost("{ptId:int}/toggle")]
    public IActionResult Toggle(int ptId, [FromBody] ToggleRequest req)
    {
        if (ptId <= 0) return BadRequest(new { message = "ไม่พบสินค้า" }); // never fall back to PartCode ('-' is shared by many STORE-WIP items)
        if (Me?.CanEditProduct != true) return Deny();
        var ts = req.StkId.HasValue ? _stocks.GetStocks().FirstOrDefault(s => s.StkId == req.StkId.Value) : _stocks.GetStocks().FirstOrDefault(s => s.IsMain);
        if (ts != null && !PcEdit(ts)) return Deny($"คุณไม่มีสิทธิ์แก้ไขคลัง {ts.Code}");
        if (!_svc.UpdateShowStatus(req.PartCode, req.Show, Uid, req.StkId, ptId)) return Fail("บันทึกไม่สำเร็จ");
        LogService.WriteLog(Uid, "TOGGLE_STATUS", $" | Set show status to {(req.Show ? "Enabled" : "Disabled")}{(req.StkId.HasValue ? $" | Stock id: {req.StkId}" : "")}  | PDNAME : {req.PartName}", req.PartCode);
        return Ok(new { message = req.Show ? "แสดงรายการแล้ว" : "ซ่อนรายการแล้ว" });
    }

    public sealed record DeleteRequest(string PartCode, string PartName);

    [HttpPost("{ptId:int}/delete")]
    public IActionResult Delete(int ptId, [FromBody] DeleteRequest req)
    {
        if (ptId <= 0) return BadRequest(new { message = "ไม่พบสินค้า" }); // never fall back to PartCode ('-' is shared by many STORE-WIP items)
        if (Me?.CanDeleteProduct != true) return Deny();
        var noDel = StocksOf(req.PartCode, ptId).Where(s => !PcDelete(s)).Select(s => s.Code).ToList();
        if (noDel.Count > 0) return Deny($"คุณไม่มีสิทธิ์ลบสินค้าในคลัง {string.Join(", ", noDel)}");
        if (!_svc.DeletePart(req.PartCode, Uid, out string error, ptId))
            return Fail($"ลบสินค้า {req.PartCode} ไม่สำเร็จ\n\n{error ?? "ไม่ทราบสาเหตุ"}");
        LogService.WriteLog(Uid, "DELETE_PART", $"Deleted PDNAME : {req.PartName}", req.PartCode);
        return Ok(new { message = "ลบสำเร็จ!" });
    }

    // 🖼 รูปสินค้า -> storage/images/stock/<คลัง>/<คลัง>-NN.ext (ไม่แตะ Share ของระบบจริง)
    [HttpPost("image")]
    [RequestSizeLimit(15_000_000)]
    public async Task<IActionResult> Image(IFormFile file, [FromForm] string stockCode, [FromForm] string current)
    {
        if (Me?.CanAddProduct != true && Me?.CanEditProduct != true) return Deny();
        string ext = Path.GetExtension(file?.FileName ?? "").ToLowerInvariant();
        if (file == null || file.Length == 0 || ext is not (".png" or ".jpg" or ".jpeg")) return Fail("กรุณาเลือกไฟล์รูป (.png / .jpg)");
        try
        {
            string name = ImagePaths.NextImageName(string.IsNullOrWhiteSpace(stockCode) ? "STOCK" : stockCode, current, ext);
            string dest = ImagePaths.Resolve(name);
            string dir = Path.GetDirectoryName(dest), baseName = Path.GetFileNameWithoutExtension(dest);
            foreach (var old in Directory.GetFiles(dir, baseName + ".*")) { System.IO.File.Delete(old); ImageCacheHelper.Forget(old); }
            await using (var fs = System.IO.File.Create(dest)) await file.CopyToAsync(fs);
            ImageCacheHelper.Forget(dest);
            return Ok(new { imageFileName = name, imageUrl = $"/api/images/file?name={Uri.EscapeDataString(name)}&v={DateTime.Now.Ticks}" });
        }
        catch (Exception ex) { return Fail(ex, "ไม่สามารถอัปโหลดรูปได้"); }
    }

    // ---------------------------------------------------------------- 3D part model ("3D Part Model" folder: <Part A>.glb|.gltf + <Part A>.json call-outs)
    private object ModelDto(int ptId, string name)
    {
        var f = PartModelFiles.Find(name);
        var info = f == null ? null : new FileInfo(f);
        return new
        {
            url = info == null ? null : $"/api/products/{ptId}/model/file?v={info.LastWriteTimeUtc.Ticks}",
            fileName = info?.Name, size = info?.Length, updatedAt = info?.LastWriteTimeUtc.ToString("o"),
            specs = PartModelFiles.ReadSpecs(name)
        };
    }

    // null = ok to continue, else the error result. Edit = same rule as the product image upload.
    private IActionResult ModelGuard(int ptId, bool edit, out string code, out string name)
    {
        code = null; name = null;
        if (edit ? Me?.CanAddProduct != true && Me?.CanEditProduct != true : Me?.CanViewProductControl != true) return Deny();
        var p = ptId > 0 ? _svc.GetPartNames(ptId) : null;
        if (p == null) return NotFound(new { message = "ไม่พบสินค้า" });
        code = p.Value.Code ?? p.Value.PartA;
        name = PartModelFiles.FileBase(ptId, p.Value.PartA, p.Value.PartB, p.Value.Code);
        return null;
    }

    [HttpGet("{ptId:int}/model")]
    public IActionResult GetModel(int ptId) => ModelGuard(ptId, false, out _, out string name) ?? Ok(ModelDto(ptId, name));

    [HttpGet("{ptId:int}/model/file")]
    public IActionResult GetModelFile(int ptId)
    {
        if (ModelGuard(ptId, false, out _, out string name) is { } err) return err;
        string f = PartModelFiles.Find(name);
        if (f == null) return NotFound(new { message = "ยังไม่มีไฟล์ 3D" });
        return PhysicalFile(f, PartModelFiles.ContentType(f),
                            new DateTimeOffset(System.IO.File.GetLastWriteTimeUtc(f)), null);
    }

    [HttpPost("{ptId:int}/model")]
    [RequestSizeLimit(PartModelFiles.MaxBytes + 1_000_000)]
    public async Task<IActionResult> UploadModel(int ptId, IFormFile file)
    {
        if (ModelGuard(ptId, true, out string code, out string name) is { } err) return err;
        try
        {
            string ext = Path.GetExtension(file?.FileName ?? "").ToLowerInvariant();
            if (file != null && file.Length > PartModelFiles.MaxBytes) return Fail("ไฟล์ใหญ่เกิน 50 MB");   // before reading it into memory
            byte[] data;
            await using (var ms = new MemoryStream()) { if (file != null) await file.CopyToAsync(ms); data = ms.ToArray(); }
            string bad = PartModelFiles.Validate(ext, data);
            if (bad != null) return Fail(bad);
            Directory.CreateDirectory(global::Nexus.Core.Storage.PartModels);
            // temp file + move = a reader never gets a half-written model
            string dest = Path.Combine(global::Nexus.Core.Storage.PartModels, name + ext), tmp = dest + "." + Guid.NewGuid().ToString("N") + ".tmp";
            await System.IO.File.WriteAllBytesAsync(tmp, data);
            System.IO.File.Move(tmp, dest, overwrite: true);
            foreach (var other in PartModelFiles.Exts.Where(x => x != ext)) System.IO.File.Delete(Path.Combine(global::Nexus.Core.Storage.PartModels, name + other));   // one model per part
            LogService.WriteLog(Uid, "EDIT_PART", $" | 3D MODEL: uploaded {Path.GetFileName(file.FileName)} as {name}{ext} ({data.Length:N0} bytes)", code);
            return Ok(ModelDto(ptId, name));
        }
        catch (Exception ex) { return Fail(ex, "ไม่สามารถอัปโหลดไฟล์ 3D ได้"); }
    }

    [HttpDelete("{ptId:int}/model")]
    public IActionResult DeleteModel(int ptId)
    {
        if (ModelGuard(ptId, true, out string code, out string name) is { } err) return err;
        try
        {
            foreach (var e in PartModelFiles.Exts.Append(".json")) System.IO.File.Delete(Path.Combine(global::Nexus.Core.Storage.PartModels, name + e));
            LogService.WriteLog(Uid, "EDIT_PART", " | 3D MODEL: deleted", code);
            return Ok(ModelDto(ptId, name));
        }
        catch (Exception ex) { return Fail(ex, "ลบไฟล์ 3D ไม่สำเร็จ"); }
    }

    public sealed record ModelSpec(string Id, string Label, double X, double Y, double Z);

    [HttpPut("{ptId:int}/model/specs")]
    public IActionResult SaveModelSpecs(int ptId, [FromBody] List<ModelSpec> specs)
    {
        if (ModelGuard(ptId, true, out string code, out string name) is { } err) return err;
        var clean = PartModelFiles.CleanSpecs(specs?.Select(s => (s.Id, s.Label, s.X, s.Y, s.Z)), out string bad);
        if (bad != null) return Fail(bad);
        try
        {
            Directory.CreateDirectory(global::Nexus.Core.Storage.PartModels);
            System.IO.File.WriteAllText(Path.Combine(global::Nexus.Core.Storage.PartModels, name + ".json"), System.Text.Json.JsonSerializer.Serialize(clean));
            LogService.WriteLog(Uid, "EDIT_PART", $" | 3D MODEL: saved {clean.Count} spec call-out(s)", code);
            return Ok(ModelDto(ptId, name));
        }
        catch (Exception ex) { return Fail(ex, "บันทึกจุดสเปกไม่สำเร็จ"); }
    }

    // ---------------------------------------------------------------- Template / Import / Export QR
    [HttpGet("template")]
    public IActionResult Template([FromQuery] int? stkId)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        var stocks = _stocks.GetStocks().Where(s => PcView(s)).ToList();   // ALL template = only stocks this user can view
        var forStock = stkId.HasValue ? stocks.FirstOrDefault(s => s.StkId == stkId.Value) : null;
        if (stkId.HasValue && forStock == null) return Deny();
        try
        {
            string path = ImportTemplateService.NewPath(ImportTemplateService.Systems.Product, forStock == null ? "ALL_STOCKS_Template" : $"{forStock.Code}_Template");
            var form = forStock == null ? null : LayoutOf(new ProductControlLayoutService().GetAll(), forStock.StkId).FormFields;
            new ImportTemplateService().CreatePartTemplate(path, stocks, forStock, form);
            LogService.WriteLog(Uid, "PART_TEMPLATE", $"File: {Path.GetFileName(path)} | Stock: {forStock?.Code ?? "ALL"}", "");
            return Download(path);
        }
        catch (Exception ex) { return Fail(ex, "สร้างไฟล์ Template ไม่สำเร็จ"); }
    }

    [HttpGet("template/options")]
    public IActionResult TemplateOptions()
    {
        if (Me?.CanViewProductControl != true) return Deny();
        var lay = new ProductControlLayoutService().GetAll();
        return Ok(_stocks.GetStocks().Where(s => PcView(s) && string.IsNullOrWhiteSpace(s.SharePartsFrom)).Select(s => new   // STORE-FG is a live view (StorePC) but its template is still wanted; shared-part stocks (COAT/ZINC/SL/FINAL) are not
        {
            s.StkId, s.Code, s.Name, heads = string.Join(" · ", ImportTemplateService.PartHeadsForForm(s, LayoutOf(lay, s.StkId).FormFields).Where(h => h != "NO")), s.CountCoil
        }));
    }

    [HttpPost("import")]
    [RequestSizeLimit(30_000_000)]
    public async Task<IActionResult> ImportPreview(IFormFile file)
    {
        if (Me?.CanAddProduct != true) return Deny("คุณไม่มีสิทธิ์ Import สินค้า");
        byte[] data;
        try { data = await ReadUpload(file); } catch (Exception ex) { return Fail(ex); }
        try
        {
            // review only (nothing written) · the bytes stay in the upload cache (memory only, never on disk) and are parsed again on apply
            var svc = new PartImportService();
            var rows = svc.ReadExcel(data, _stocks.GetStocks());
            var (items, errors) = PartImportService.Preview(rows, svc.LoadExisting());
            return Ok(new ImportPreviewDto(_uploads.Put("", file.FileName, Uid, "parts", data), file.FileName, "PRODUCT CONTROL", items, errors));
        }
        catch (Exception ex) { return Fail(ex, "อ่านไฟล์ Excel ไม่สำเร็จ"); }
    }

    // re-reads + re-validates the uploaded file with the user's edits / exclusions, then the unchanged register path (new parts only)
    [HttpPost("import/apply")]
    public IActionResult ImportApply([FromBody] ImportApplyRequest req)
    {
        if (Me?.CanAddProduct != true) return Deny("คุณไม่มีสิทธิ์ Import สินค้า");
        var it = string.IsNullOrEmpty(req?.Id) ? null : _uploads.Get(req.Id, Uid, "parts");
        if (it == null) return Fail("ไฟล์หมดเวลาแล้ว กรุณาเลือกไฟล์ใหม่");
        try
        {
            var (edits, skip) = PartImportService.ApplyArgs(req);
            var stocks = _stocks.GetStocks();
            var rows = new PartImportService().ReadExcel((byte[])it.State, stocks, edits, skip);
            var stillBad = PartImportService.StillBad(rows, edits, skip);
            if (stillBad.Count > 0)
                return Fail("แถวที่แก้ไขยังไม่ผ่าน:\n" + string.Join("\n", stillBad.Take(8).Select(r => $"• แถว {r.RowNumber}: {(string.IsNullOrEmpty(r.Code) ? "-" : r.Code)} - {r.Error}")));
            var valid = rows.Where(r => r.IsValid).ToList();
            if (valid.Count == 0) return Fail("ไม่มีรายการที่ลงทะเบียนได้ (ทุกแถวถูกข้าม หรือมีในระบบแล้ว)");
            int count = new PartImportService().ApplyImport(rows, Uid);
            int skipped = rows.Count(r => !r.IsValid && !skip.Contains(r.RowNumber));
            LogService.WriteLog(Uid, "REGISTER_PART_IMPORT",
                $"Import Excel: {it.FileName} | Registered: {count} | Skipped rows: {rows.Count(r => !r.IsValid)} | Excluded: {skip.Count} | Edited rows: {edits.Count} | Coils: {valid.Count(r => r.CoilNo != null)} | Codes: {string.Join(", ", valid.Where(v => !v.IsCoilExtra).Select(v => v.Code).Take(50))}", "");
            _uploads.Remove(req.Id);
            // Store (Max-Min) tables of every stock that got parts (the watcher also polls; this is immediate)
            var main = stocks.FirstOrDefault(s => s.IsMain)?.StkId;
            foreach (int id in valid.SelectMany(r => r.InMain && main.HasValue ? r.OtherStockIds.Append(main.Value) : r.OtherStockIds).Distinct())
                LiveBus.Publish("store:" + id, "store");
            LiveBus.Publish("data", "products");
            return Ok(new { message = $"ลงทะเบียนสินค้าใหม่สำเร็จ {count:N0} รายการ" + (skipped > 0 ? $"\n⚠ ข้ามแถวที่ไม่ผ่านการตรวจ {skipped:N0} แถว" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
        catch (Exception ex) { return Fail(ex, "ลงทะเบียนไม่สำเร็จ (ยกเลิกทั้งไฟล์ ไม่มีรายการใดถูกบันทึก)"); }
    }

    [HttpGet("count")]
    public IActionResult Count([FromQuery] int? stkId, [FromQuery] string customer = null)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        return Ok(new { count = ByCustomer(_svc.GetInventoryForQR("", stkId), customer).Count });
    }

    public sealed record ExportQrRequest(string Mode, List<int> Ids, int? StkId, string Key, string StockName, string Customer);

    // ▣ EXPORT QR (PDF A4) ตามรูปแบบที่ตั้งไว้ของคลังในช่องกรอง (ADMIN > QR CODE)
    [HttpPost("export-qr")]
    public IActionResult ExportQr([FromBody] ExportQrRequest req)
    {
        if (Me?.CanViewProductControl != true) return Deny();
        List<ProductControlModel> items;
        if (req.Mode == "ALL") items = ByCustomer(_svc.GetInventoryForQR("", req.StkId), req.Customer);
        else
        {
            var ids = new HashSet<int>(req.Ids ?? new());
            items = _svc.GetInventoryForQR("", req.StkId).Where(p => ids.Contains(p.PtId)).ToList();
            if (items.Count < ids.Count) items = _svc.GetInventoryForQR("", null).Where(p => ids.Contains(p.PtId)).ToList();
        }
        string stockName = string.IsNullOrWhiteSpace(req.StockName) ? "ALL STOCKS" : req.StockName;
        if (items.Count == 0) return Fail(req.Mode == "ALL" ? $"ไม่มีสินค้าใน {stockName}" : "กรุณาเลือกรายการที่ต้องการ Export อย่างน้อย 1 รายการครับ");
        try
        {
            var lay = LayoutOf(new ProductControlLayoutService().GetAll(), req.StkId);
            var qrFields = lay.QrFields.ToList(); var labelFields = lay.QrLabel.ToList();
            bool needCoils = qrFields.Concat(labelFields).Any(k => k == "MOTHER" || k == "COILNO");
            var coils = needCoils ? new ProductControlLayoutService().GetCoils(req.StkId) : null;
            string pdf = new ExportService().GenerateA4Pdf(items, qrFields, labelFields, coils, lay.QrSep);
            string qrText = QrFormat.Sample(qrFields, lay.QrSep);
            if (req.Mode == "ALL")
                LogService.WriteLog(Uid, "EXPORT_QR_PDF", $"Exported QR Code to PDF: ALL IN {stockName} ({items.Count:N0} items) | QR: {qrText}", stockName);
            else
                foreach (var item in items) LogService.WriteLog(Uid, "EXPORT_QR_PDF", $"Exported QR Code to PDF for Part: {item.PartName} | QR: {qrText}", item.PartCode);
            return Download(pdf, "application/pdf");
        }
        catch (Exception ex) { return Fail(ex, "Export ไม่สำเร็จ"); }
    }

    public sealed record PickingRequest(string Mode, List<int> Ids, int? StkId, string StockName, string Layout, string Running, string Customer);

    // ▣ EXPORT QR › PICKING: ข้อมูลการ์ดแบบ Pick List ของสินค้า (หน้าเว็บวาดการ์ด + พิมพ์ / PDF เอง)
    //   RUNNING (แทน Bill) · GROUP ตามการจัดกลุ่มของตาราง · PART A + CUSTOMER · PART NO · PRODUCT NAME · QUANTITY / PACKSIZE + หน่วยของคลัง
    //   QR = รูปแบบที่ตั้งไว้ของคลัง (ADMIN > QR CODE) - สแกนได้เหมือนป้าย QR เดิม
    [HttpPost("picking")]
    public IActionResult Picking([FromBody] PickingRequest req)
    {
        // Store page › EXCEL › PRINT PICK LIST: a user who can view this stock may print its cards (no Product Control rights needed)
        bool storeUser = StoreViewer(req.StkId);
        if (!storeUser && Me?.CanViewProductControl != true) return Deny();
        if (!storeUser && StockDenied(req.StkId) is { } denied) return denied;
        List<ProductControlModel> items;
        if (req.Mode == "ALL") items = ByCustomer(_svc.GetInventoryForQR("", req.StkId), req.Customer);
        else
        {
            var ids = new HashSet<int>(req.Ids ?? new());
            items = _svc.GetInventoryForQR("", req.StkId).Where(p => ids.Contains(p.PtId)).ToList();
            if (items.Count < ids.Count && Me?.CanViewProductControl == true) items = _svc.GetInventoryForQR("", null).Where(p => ids.Contains(p.PtId)).ToList();
            var order = (req.Ids ?? new()).Select((id, i) => (id, i)).GroupBy(x => x.id).ToDictionary(g => g.Key, g => g.First().i);
            items = items.OrderBy(p => order.TryGetValue(p.PtId, out int i) ? i : int.MaxValue).ToList();
        }
        string stockName = string.IsNullOrWhiteSpace(req.StockName) ? "ALL STOCKS" : req.StockName;
        if (items.Count == 0) return Fail(req.Mode == "ALL" ? $"ไม่มีสินค้าใน {stockName}" : "กรุณาเลือกรายการที่ต้องการ Export อย่างน้อย 1 รายการครับ");
        try
        {
            var lay = LayoutOf(new ProductControlLayoutService().GetAll(), req.StkId);
            var qrFields = lay.QrFields.ToList();
            var coils = qrFields.Any(k => k == "MOTHER" || k == "COILNO") ? new ProductControlLayoutService().GetCoils(req.StkId) : null;
            string GroupOf(ProductControlModel p)
            {
                string g = lay.GroupBy == "CUSTOMER" ? p.Customer : lay.GroupBy == "SUPPLIER" ? p.CustomerCode : p.Category;
                return string.IsNullOrWhiteSpace(g) || g.Trim() == "-" ? "" : g.Trim();
            }
            string T(string v) => string.IsNullOrWhiteSpace(v) || v.Trim() == "-" ? "" : v.Trim();
            var stock = req.StkId.HasValue ? _stocks.GetStock(req.StkId.Value) : null;
            var units = new FieldPresetService().GetUnits().Select(u => u.Unit).ToList();
            return Ok(new
            {
                unit = T(stock?.Unit),
                units,
                items = items.Select(p => new
                {
                    ptId = p.PtId, code = T(p.PartCode), partNo = T(p.PartNo), name = T(p.PartName), partA = T(p.PartA), customer = T(p.Customer),
                    packSize = T(p.PackSize), group = GroupOf(p), qr = QrFormat.Content(p, qrFields, coils, lay.QrSep)
                })
            });
        }
        catch (Exception ex) { return Fail(ex, "โหลดข้อมูล PICKING ไม่สำเร็จ"); }
    }

    public sealed record PickingRunRequest(int? StkId, int Count);

    // 🔢 เลขรันของการ์ด PICKING (ต่อคลัง ต่อปี เก็บที่ Nexus.PickingRun ไม่ใช่ในเครื่อง)
    //   Count = 0 -> ดูเลขถัดไปตอนเปิดหน้าต่าง · Count > 0 -> จองจริงตอนกดพิมพ์ (atomic กันสองเครื่องได้เลขซ้ำ)
    //   เช็กแค่ล็อกอินอยู่ เพราะ PENTA STOCK review ก็พิมพ์การ์ดชุดนี้ด้วยสิทธิ์คลัง ไม่ใช่สิทธิ์ ProductControl
    [HttpPost("picking/run")]
    public IActionResult PickingRun([FromBody] PickingRunRequest req)
    {
        if (Me == null) return Deny();
        var svc = new PickingRunService();
        if (!svc.HasTable) return Fail("ยังไม่ได้ติดตั้งตารางเลขรัน PICKING - รัน database/nexus/76_Picking_Run.sql ที่ฐานข้อมูลก่อนครับ");
        int n = Math.Clamp(req?.Count ?? 0, 0, 20000);
        try
        {
            var (year, start) = n == 0 ? svc.Peek(req?.StkId ?? 0) : svc.Reserve(req.StkId ?? 0, n, Uid);
            return Ok(new { year, start });
        }
        catch (Exception ex) { return Fail(ex, "จองเลขรัน PICKING ไม่สำเร็จ"); }
    }

    private bool StoreViewer(int? stkId) => stkId is int sid && _stocks.GetStock(sid) is { } st && Me?.CanViewStock(st) == true;

    // 🖨 PICKING พิมพ์ / PDF แล้ว -> Activity Log
    [HttpPost("picking/log")]
    public IActionResult PickingLog([FromBody] PickingRequest req)
    {
        if (!StoreViewer(req.StkId) && Me?.CanViewProductControl != true) return Deny();
        string stockName = string.IsNullOrWhiteSpace(req.StockName) ? "ALL STOCKS" : req.StockName;
        LogService.WriteLog(Uid, "EXPORT_QR_PICKING", $"Picking cards: {stockName} ({req.Ids?.Count ?? 0:N0} items) | {req.Layout} | RUNNING {req.Running}", stockName);
        return Ok(new { ok = true });
    }

    // ---------------------------------------------------------------- 🛠 ADMIN (Level 1)
    [HttpGet("admin")]
    public IActionResult Admin()
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        var stocks = _stocks.GetStocks();
        var layouts = new ProductControlLayoutService().GetAll();
        var counts = _svc.GetStockPartCounts(stocks);
        return Ok(new
        {
            stocks = stocks.Select(s => new { s.StkId, s.Code, s.Name, s.StockType, s.IsMain, s.SharePartsFrom, count = counts.TryGetValue(s.StkId, out int n) ? n : 0 }),
            layouts = stocks.Select(s => (int?)s.StkId).Prepend(null).Select(id => new { stkId = id ?? 0, code = id == null ? "ALL STOCKS" : stocks.First(s => s.StkId == id).Code, layout = LayoutOf(layouts, id) }),
            columns = ProductControlColumns.All.Select(c => new { key = c.Key, label = c.Label }),
            qrFields = QrFormat.Fields.Select(c => new { key = c.Key, label = c.Label }),
            groups = ProductControlColumns.Groups,
            defaultOrder = ProductControlColumns.DefaultOrder,
            formFields = FormFieldList.All.Select(c => new { key = c.Key, label = c.Label }),
            hasFormFields = DbSchema.HasFormFields,
            hasCustomFields = CustomFieldService.Ready,
            hasDropdown = CustomFieldService.HasUnitAndOptions,
            customFields = new CustomFieldService().GetDefs().Select(d => new
            {
                d.FieldId, d.StockId, key = d.Key, d.Label, type = d.DataType, values = d.ValueCount, d.Unit,
                options = d.Options.Select(o => new { id = o.OptionId, o.Value, o.Uses }),
                d.Suggest, d.AutoFrom, isNew = IsNew(d)
            }),
            hasHelpers = CustomFieldService.HasHelpers,
            hasPresets = FieldPresetService.Ready,
            fieldTypes = new FieldPresetService().GetTypes().Select(t => new { t.Id, t.Name, baseType = t.BaseType, t.Unit }),
            fieldUnits = new FieldPresetService().GetUnits().Select(u => new { u.Id, u.Unit, group = u.Group }),
            hasQrFields = DbSchema.HasQrFields,
            hasQrSep = DbSchema.HasQrSep,
            // 🏷 PICKLIST PANTA (stocks with PentaPicking) + the Barcode Format that reads the card (admin hint)
            pantaFields = PantaQr.All.Select(c => new { key = c.Key, label = c.Label }),
            pantaStocks = stocks.Where(s => s.PentaPicking).Select(s => s.StkId),
            hasPantaQr = DbSchema.HasPantaQr,
            pantaFormat = PantaFormat()
        });
    }

    // Barcode Format "Picklist-Panta" (script 147): field position per card key · null = not set up
    private object PantaFormat()
    {
        var f = _stocks.GetFormats().FirstOrDefault(x => string.Equals(x.Name, "Picklist-Panta", StringComparison.OrdinalIgnoreCase));
        if (f == null) return null;
        var pos = new Dictionary<string, int>();
        void Add(string key, int? p) { if (p > 0) pos[key] = p.Value; }
        Add("CODE", f.CodePos);
        Add("NAME", f.MatchByName ? f.NamePositions().FirstOrDefault() : (int?)null);
        Add("MOTHER", f.MotherCoilPos);
        Add("COILNO", f.CoilNoPos);
        Add("WEIGHT", f.QtyPos);
        return new { name = f.Name, delimiter = f.Delimiter, positions = pos };
    }

    public sealed record LayoutSave(int StkId, List<string> Columns, string GroupBy, List<string> QrFields, List<string> QrLabel, List<string> FormFields = null, string QrSep = null,
                                    List<string> PantaFields = null, string PantaSep = null);

    [HttpPost("admin/layouts")]
    public IActionResult SaveLayouts([FromBody] List<LayoutSave> list)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        if (list == null || list.Count == 0) return Ok();
        var now = new ProductControlLayoutService().GetAll();
        var save = new List<ProductControlLayout>();
        foreach (var r in list)
        {
            var l = LayoutOf(now, r.StkId == 0 ? null : r.StkId).Clone();
            l.StockId = r.StkId;
            if (r.Columns != null)
            {
                var cols = ProductControlColumns.Parse(string.Join(",", r.Columns));
                if (cols.Count == 0) return Fail($"กรุณาเลือกคอลัมน์อย่างน้อย 1 คอลัมน์");
                l.Columns = cols;
                l.GroupBy = ProductControlColumns.Groups.Contains(r.GroupBy) ? r.GroupBy : "CATEGORY";
            }
            if (r.QrFields != null)
            {
                var qf = QrFormat.Parse(string.Join(",", r.QrFields), QrFormat.DefaultFields);
                if (!qf.Contains("CODE")) qf.Insert(0, "CODE");
                if (!DbSchema.HasQrFields && !(qf.SequenceEqual(new[] { "CODE" }) || qf.SequenceEqual(QrFormat.DefaultFields)))
                    return Fail("ฐานข้อมูลยังไม่รองรับรูปแบบนี้ กรุณารัน Database/Update_20261017b.sql ก่อน");
                l.QrFields = qf;
                l.QrLabel = QrFormat.Parse(string.Join(",", r.QrLabel ?? new()), QrFormat.DefaultLabel);
                string sep = QrFormat.CleanSep(r.QrSep);
                if (!DbSchema.HasQrSep && sep != QrFormat.DefaultSep)
                    return Fail("ฐานข้อมูลยังไม่รองรับการตั้งตัวคั่น QR กรุณารัน database/nexus/16_Qr_Separator.sql ก่อน");
                l.QrSep = sep;
            }
            if (r.FormFields != null)
            {
                if (!DbSchema.HasFormFields) return Fail("ฐานข้อมูลยังไม่รองรับช่องกรอกตามคลัง กรุณารัน database/nexus/09_ProductControl_FormFields.sql");
                l.FormFields = FormFieldList.Parse(string.Join(",", r.FormFields));
            }
            if (r.PantaFields != null || r.PantaSep != null)
            {
                if (!DbSchema.HasPantaQr) return Fail("ฐานข้อมูลยังไม่รองรับ PICKLIST PANTA กรุณารัน database/nexus/147_Panta_Picklist.sql");
                if (r.PantaFields != null) l.PantaFields = PantaQr.Parse(r.PantaFields);
                if (r.PantaSep != null) l.PantaSep = PantaQr.CleanSep(r.PantaSep);
            }
            save.Add(l);
        }
        try
        {
            new ProductControlLayoutService().Save(save, Uid);
            bool qr = list.Any(r => r.QrFields != null);
            bool panta = list.Any(r => r.PantaFields != null || r.PantaSep != null);
            if (panta)
                LogService.WriteLog(Uid, "PRODUCT_CONTROL_PANTA_QR",
                    string.Join(" | ", save.Select(l => $"{l.StockId}: {string.Join(",", l.PantaFields)} (SEP '{l.PantaSep}')")), "");
            if (!panta || qr || list.Any(r => r.Columns != null || r.FormFields != null))   // a PANTA-only save logs only PRODUCT_CONTROL_PANTA_QR
                LogService.WriteLog(Uid, qr ? "PRODUCT_CONTROL_QR" : "PRODUCT_CONTROL_LAYOUT",
                    string.Join(" | ", save.Select(l => qr
                        ? $"{l.StockId}: QR {QrFormat.Sample(l.QrFields, l.QrSep)} / LABEL {string.Join(", ", l.QrLabel.Select(ProductControlColumns.Label))}"
                        : $"{l.StockId}: {l.GroupBy} | {string.Join(",", l.Columns)}")), "");
            return Ok(new { message = "บันทึกแล้ว" });
        }
        catch (Exception ex) { return Fail(ex, "บันทึกไม่สำเร็จ"); }
    }

    // ➕ CUSTOM FIELDS (Level 1): เพิ่ม / แก้ชื่อ-ชนิด / ลบ ช่องกรอกของคลัง · ทุกครั้งลง Activity Log
    public sealed record FieldSave(int StkId, string Label, string Type, string Unit = null, bool? Suggest = null, string AutoFrom = null);

    // ป้าย NEW: ช่องที่สร้างไม่เกิน 4 สัปดาห์
    private static bool IsNew(CustomFieldDef d) => d.CreatedAt.HasValue && d.CreatedAt.Value > DateTime.Now.AddDays(-28);

    // ตั้งช่วยกรอกหลังเพิ่ม / แก้ (ส่งมาเฉพาะเมื่อฐานรองรับ)
    private static void ApplyHelpers(int fieldId, FieldSave r, string uid)
    {
        if (r?.Suggest.HasValue == true && CustomFieldService.HasHelpers) new CustomFieldService().SetHelpers(fieldId, r.Suggest.Value, r.AutoFrom, uid);
    }

    [HttpPost("admin/fields")]
    public IActionResult AddField([FromBody] FieldSave r)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        if (!CustomFieldService.Ready) return Fail("ฐานข้อมูลยังไม่รองรับช่องกรอกเพิ่มเอง กรุณารัน database/nexus/12_Custom_Fields.sql");
        var s = _stocks.GetStocks().FirstOrDefault(x => x.StkId == r?.StkId);
        if (s == null) return Fail("กรุณาเลือกคลัง");
        try
        {
            var d = new CustomFieldService().Add(s.StkId, r.Label, r.Type, Uid, r.Unit);
            ApplyHelpers(d.FieldId, r, Uid);
            LogService.WriteLog(Uid, "CUSTOM_FIELD_ADD", $"{s.Code} | {d.Key} {d.Label} ({d.DataType}{(d.Unit == null ? "" : " " + d.Unit)})", s.Code);
            return Ok(new { message = $"เพิ่มช่อง \"{d.Label}\" ให้ {s.Code} แล้ว\nเลือกแสดงได้ที่ FORM FIELDS / TABLE COLUMNS และหน้า Store (EDIT STOCK)", key = d.Key });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    [HttpPut("admin/fields/{id:int}")]
    public IActionResult EditField(int id, [FromBody] FieldSave r)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var (o, n) = new CustomFieldService().Update(id, r?.Label, r?.Type, Uid, r?.Unit);
            ApplyHelpers(id, r, Uid);
            string code = _stocks.GetStocks().FirstOrDefault(x => x.StkId == o.StockId)?.Code ?? "";
            LogService.WriteLog(Uid, "CUSTOM_FIELD_EDIT", $"{code} | {o.Key} | {o.Label} ({o.DataType}{(o.Unit == null ? "" : " " + o.Unit)}) -> {n.Label} ({n.DataType}{(n.Unit == null ? "" : " " + n.Unit)})", code);
            return Ok(new { message = "แก้ไขช่องแล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    // 🧩 TYPES & UNITS (Level 1): ชนิดสำเร็จรูป (ชนิดพื้นฐาน + หน่วย) / รายการหน่วยของช่อง NUMBER - เพิ่ม / แก้ / ลบ · ลง Activity Log
    public sealed record TypeSave(string Name, string BaseType, string Unit);
    public sealed record UnitSave(string Unit, string Group);

    private IActionResult Preset(Func<string> run)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try { return Ok(new { message = run() }); }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    [HttpPost("admin/field-types")]
    public IActionResult AddType([FromBody] TypeSave r) => Preset(() =>
    {
        new FieldPresetService().SaveType(0, r?.Name, r?.BaseType, r?.Unit, Uid);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_TYPE", $"ADD {r?.Name} = {r?.BaseType} {r?.Unit}", "");
        return "เพิ่มชนิดแล้ว";
    });

    [HttpPut("admin/field-types/{id:int}")]
    public IActionResult EditType(int id, [FromBody] TypeSave r) => Preset(() =>
    {
        new FieldPresetService().SaveType(id, r?.Name, r?.BaseType, r?.Unit, Uid);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_TYPE", $"EDIT #{id} -> {r?.Name} = {r?.BaseType} {r?.Unit}", "");
        return "แก้ไขชนิดแล้ว";
    });

    [HttpPost("admin/field-types/{id:int}/delete")]
    public IActionResult DeleteType(int id) => Preset(() =>
    {
        new FieldPresetService().DeleteType(id);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_TYPE", $"DELETE #{id}", "");
        return "ลบชนิดแล้ว (ช่องที่สร้างจากชนิดนี้ไว้แล้วไม่เปลี่ยน)";
    });

    [HttpPost("admin/field-units")]
    public IActionResult AddUnit([FromBody] UnitSave r) => Preset(() =>
    {
        new FieldPresetService().SaveUnit(0, r?.Unit, r?.Group, Uid);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_UNIT", $"ADD {r?.Unit} ({r?.Group})", "");
        return "เพิ่มหน่วยแล้ว";
    });

    [HttpPut("admin/field-units/{id:int}")]
    public IActionResult EditUnit(int id, [FromBody] UnitSave r) => Preset(() =>
    {
        new FieldPresetService().SaveUnit(id, r?.Unit, r?.Group, Uid);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_UNIT", $"EDIT #{id} -> {r?.Unit} ({r?.Group})", "");
        return "แก้ไขหน่วยแล้ว";
    });

    [HttpPost("admin/field-units/{id:int}/delete")]
    public IActionResult DeleteUnit(int id) => Preset(() =>
    {
        new FieldPresetService().DeleteUnit(id);
        LogService.WriteLog(Uid, "CUSTOM_FIELD_UNIT", $"DELETE #{id}", "");
        return "ลบหน่วยแล้ว (ช่องที่ใช้หน่วยนี้อยู่ไม่เปลี่ยน)";
    });

    // ใช้ช่องที่มีอยู่แล้วกับคลังอื่น (ชื่อ / ชนิด / หน่วย / รายการ DROPDOWN / ช่วยกรอก เดียวกัน)
    public sealed record FieldCopy(int StkId);

    [HttpPost("admin/fields/{id:int}/copy")]
    public IActionResult CopyField(int id, [FromBody] FieldCopy r)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        var s = _stocks.GetStocks().FirstOrDefault(x => x.StkId == r?.StkId);
        if (s == null) return Fail("กรุณาเลือกคลัง");
        try
        {
            var d = new CustomFieldService().CopyTo(id, s.StkId, Uid);
            LogService.WriteLog(Uid, "CUSTOM_FIELD_ADD", $"{s.Code} | {d.Key} {d.Label} ({d.DataType}{(d.Unit == null ? "" : " " + d.Unit)}) copied from CF{id}", s.Code);
            return Ok(new { message = $"เพิ่มช่อง \"{d.Label}\" ให้ {s.Code} แล้ว\nเลือกแสดงได้ที่ FORM FIELDS / TABLE COLUMNS และหน้า Store (EDIT STOCK)", key = d.Key });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    // ช่วยกรอก (หน้าลงทะเบียน): ค่าที่เคยกรอก / ค่าที่เติมอัตโนมัติจากช่องต้นทาง
    [HttpGet("fields/{id:int}/suggest")]
    public IActionResult FieldSuggest(int id)
    {
        if (Me == null) return Deny();
        try { return Ok(new CustomFieldService().Suggestions(id)); }
        catch (Exception ex) { return Fail(ex, "โหลดรายการไม่สำเร็จ"); }
    }

    [HttpGet("fields/{id:int}/auto")]
    public IActionResult FieldAuto(int id, [FromQuery] string value)
    {
        if (Me == null) return Deny();
        try { return Ok(new { value = new CustomFieldService().AutoValue(id, value) }); }
        catch (Exception ex) { return Fail(ex, "เติมอัตโนมัติไม่สำเร็จ"); }
    }

    [HttpPost("admin/fields/{id:int}/delete")]
    public IActionResult DeleteField(int id)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var o = new CustomFieldService().Delete(id);
            string code = _stocks.GetStocks().FirstOrDefault(x => x.StkId == o.StockId)?.Code ?? "";
            LogService.WriteLog(Uid, "CUSTOM_FIELD_DELETE", $"{code} | {o.Key} {o.Label} | ลบค่าของสินค้า {o.ValueCount:N0} รายการ", code);
            LiveBus.Publish("store:" + o.StockId, "store");
            return Ok(new { message = $"ลบช่อง \"{o.Label}\" แล้ว (ค่าที่เคยกรอก {o.ValueCount:N0} รายการถูกลบด้วย)" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    // ▾ รายการของช่อง DROPDOWN (Level 1): เพิ่ม / แก้ชื่อ (ค่าของสินค้าเปลี่ยนตาม) / ลบ (ค่าของสินค้าว่าง) / เรียงลำดับ
    public sealed record OptionSave(string Value);

    private string CodeOf(int stkId) => _stocks.GetStocks().FirstOrDefault(x => x.StkId == stkId)?.Code ?? "";

    [HttpPost("admin/fields/{id:int}/options")]
    public IActionResult AddOption(int id, [FromBody] OptionSave r)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var (d, v) = new CustomFieldService().AddOption(id, r?.Value, Uid);
            LogService.WriteLog(Uid, "CUSTOM_OPTION_ADD", $"{CodeOf(d.StockId)} | {d.Key} {d.Label} | + {v}", CodeOf(d.StockId));
            return Ok(new { message = $"เพิ่ม \"{v}\" ใน {d.Label} แล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    [HttpPut("admin/options/{optionId:int}")]
    public IActionResult RenameOption(int optionId, [FromBody] OptionSave r)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var (d, old, n) = new CustomFieldService().RenameOption(optionId, r?.Value, Uid);
            LogService.WriteLog(Uid, "CUSTOM_OPTION_EDIT", $"{CodeOf(d.StockId)} | {d.Key} {d.Label} | {old} -> {r.Value?.Trim()} | สินค้าเปลี่ยนตาม {n:N0}", CodeOf(d.StockId));
            return Ok(new { message = $"แก้รายการแล้ว" + (n > 0 ? $" (สินค้าที่เลือกค่าเดิม {n:N0} รายการเปลี่ยนตาม)" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    [HttpPost("admin/options/{optionId:int}/delete")]
    public IActionResult DeleteOption(int optionId)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var (d, v, n) = new CustomFieldService().DeleteOption(optionId);
            LogService.WriteLog(Uid, "CUSTOM_OPTION_DELETE", $"{CodeOf(d.StockId)} | {d.Key} {d.Label} | - {v} | ล้างค่าของสินค้า {n:N0}", CodeOf(d.StockId));
            return Ok(new { message = $"ลบ \"{v}\" แล้ว" + (n > 0 ? $" (สินค้าที่เลือกค่านี้ {n:N0} รายการเป็นค่าว่าง)" : "") });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    [HttpPost("admin/fields/{id:int}/options/order")]
    public IActionResult OrderOptions(int id, [FromBody] List<int> ids)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        try
        {
            var d = new CustomFieldService().OrderOptions(id, ids);
            LogService.WriteLog(Uid, "CUSTOM_OPTION_ORDER", $"{CodeOf(d.StockId)} | {d.Key} {d.Label}", CodeOf(d.StockId));
            return Ok(new { message = "เรียงลำดับแล้ว" });
        }
        catch (InvalidOperationException ex) { return Fail(ex.Message); }
    }

    public sealed record StockDeleteRequest(List<int> StockIds, bool All, List<int> PartIds, string Reason);

    [HttpPost("admin/delete")]
    public IActionResult AdminDelete([FromBody] StockDeleteRequest req)
    {
        if (Me?.UserLevel != 1) return Deny("เฉพาะ Admin (Level 1) เท่านั้น");
        if (string.IsNullOrWhiteSpace(req.Reason)) return Fail("กรุณาระบุเหตุผล");
        var stocks = _stocks.GetStocks().Where(s => (req.StockIds ?? new()).Contains(s.StkId)).ToList();
        if (stocks.Count == 0) return Fail("Select at least 1 stock.");
        if (!req.All && (req.PartIds == null || req.PartIds.Count == 0)) return Fail("ยังไม่ได้ติ๊กสินค้าในตาราง");
        try
        {
            var res = _svc.DeleteInStocks(stocks, req.All ? null : req.PartIds, true);
            int count = res.Deleted.Count + res.Removed.Count;
            LogService.WriteLog(Uid, "ADMIN_DELETE_PART",
                $"{(req.All ? "Delete ALL" : "Delete ticked")} in {string.Join(", ", stocks.Select(s => s.Code))} | Deleted: {res.Deleted.Count} | Removed from stock only: {res.Removed.Count} | Reason: {req.Reason.Trim()} | Codes: {string.Join(", ", res.Deleted.Concat(res.Removed).Take(100))}{(count > 100 ? " ..." : "")}",
                string.Join(",", stocks.Select(s => s.Code)));
            if (count == 0) return Ok(new { level = "warn", message = "ไม่พบสินค้าที่ตรงกับคลังที่เลือก ไม่มีรายการใดถูกลบ" });
            return Ok(new { level = "ok", message = $"ลบสินค้าออกจากระบบแล้ว {res.Deleted.Count:N0} รายการ" + (res.Removed.Count > 0 ? $"\nเอาออกเฉพาะคลังที่เลือก (ยังอยู่คลังอื่น) {res.Removed.Count:N0} รายการ" : "") });
        }
        catch (Exception ex) { return Fail(ex, "ลบไม่สำเร็จ (ยกเลิกทั้งหมด ไม่มีรายการใดถูกลบ)"); }
    }
}
