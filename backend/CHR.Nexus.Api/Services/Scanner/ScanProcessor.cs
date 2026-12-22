using Nexus.Helpers;
using Nexus.Models;
using Nexus.Services;

namespace CHR.Nexus.Api.Web.Scanner;

// 📷 Multi-Scanner: ย้าย ScanInViewModel.ProcessScan / ProcessReturnScan มาไว้ฝั่ง Server (เงื่อนไขเดิมทุกข้อ ข้อความเดิม)
//    สิ่งที่ WPF เด้งหน้าต่างถาม (เลือกคลัง / กรอกจำนวนเศษ / กรอกจำนวนคืน) -> ตอบกลับ NeedStock / NeedQty
//    แล้ว Browser ส่งบาร์โค้ดเดิมซ้ำพร้อมคำตอบ (ChosenStockId / EnteredQty) - ก่อนถึงจุดที่ถามยังไม่มีการบันทึกอะไร จึงทำซ้ำได้ปลอดภัย
public sealed class ScanRequest
{
    public string Barcode { get; set; }
    public bool Out { get; set; }
    public bool Return { get; set; }
    public bool Remainder { get; set; }
    public bool Test { get; set; }
    public bool Move { get; set; }            // 📍 MOVE LOCATION: ป้าย Coil = ย้ายไปตำแหน่ง Layout ที่สแกนไว้ (ไม่แตะยอดคลัง)
    public string EmployeeId { get; set; }
    public string Department { get; set; }
    public string Layout { get; set; }        // 📍 ตำแหน่งจัดเก็บที่สแกน QR LAYOUT ไว้ล่าสุด (คลังที่เปิดปุ่ม LAYOUT)
    public int? ChosenStockId { get; set; }
    public decimal? EnteredQty { get; set; }
    public string ClientScope { get; set; }
    public bool ReadyOut { get; set; }        // READY OUT (one-stock flow STORE-OUTS): take the ready amount out · exclusive with Out / Return / Remainder
    public string ReadyDest { get; set; }     // STORE-WIP | PRODUCTION (= leaves, no stock)
    public string ReadyQty { get; set; }      // quantity mode of READY OUT: BOXES / PACK / ALL / TYPE (see QtyRows)
    public string ReturnMode { get; set; }    // quantity mode of RETURN: BOXES / PACK / ALL / TYPE (empty = TYPE)
}

public sealed class ScanRowDto
{
    public int PartId { get; set; }
    public int StkId { get; set; }
    public string StockCode { get; set; }
    public string PartCode { get; set; }
    public string PartName { get; set; }
    public string PartACode { get; set; }
    public string Code { get; set; }          // CodeText (DISPLAY ของคลัง หรือรหัสสินค้า)
    public decimal Qty { get; set; }
    public string Status { get; set; }        // IN / OUT / RETURN / TEST
    public DateTime Time { get; set; }
    public bool IsDeductOut { get; set; }
    public string ImageUrl { get; set; }
    public string Layout { get; set; }        // 📍 ตำแหน่งจัดเก็บ ณ ตอนสแกน

    public static ScanRowDto From(ScanItemModel m) => new()
    {
        PartId = m.PartId, StkId = m.StkId, StockCode = m.StockCode, PartCode = m.PartCode, PartName = m.PartName,
        PartACode = m.PartACode, Code = m.CodeText, Qty = m.Qty, Status = m.Status, Time = m.UpdateTime, IsDeductOut = m.IsDeductOut,
        ImageUrl = m.PartId > 0 ? $"/api/images/part/{m.PartId}" : null,
        Layout = string.IsNullOrWhiteSpace(m.Layout) ? null : m.Layout
    };
}

public sealed class StockChoiceDto
{
    public int StkId { get; set; }
    public string Code { get; set; }
    public string Name { get; set; }
}

public sealed class ScanResult
{
    // Saved / Test / Error / Warning / Held / NeedStock / NeedQty / Locked / Denied / Ignored
    public string Kind { get; set; }
    public string Title { get; set; }
    public string Message { get; set; }
    public ScanRowDto Item { get; set; }
    public List<ScanRowDto> Items { get; set; }       // all rows written, in order (only when more than one row: RETURN / READY OUT by BOXES / ALL)
    public string QtyUnit { get; set; }               // NeedQty: "BOX" = ask a box count · "PCS" (or null) = pieces
    public string Focus { get; set; }               // employee / department / layout
    public List<StockChoiceDto> Candidates { get; set; }
    public bool QtyDecimal { get; set; }
    public decimal? PackSize { get; set; }            // NeedQty of RETURN: the part's Packing (popup choice "qty = PACKING")
    [System.Text.Json.Serialization.JsonIgnore]
    public (string Title, string Message, bool Ok)? Toast { get; set; }
    public string ToastTitle => Toast?.Title;
    public string ToastMessage => Toast?.Message;
    public bool? ToastOk => Toast?.Ok;
    public bool RefreshDeduct { get; set; }

    public static ScanResult Err(string msg, string title = "ERROR") => new() { Kind = "Error", Title = title, Message = msg };
    public static ScanResult Warn(string msg, string title = "WARNING") => new() { Kind = "Warning", Title = title, Message = msg };
}

public sealed class ScanProcessor
{
    private readonly ScanService _scanService = new();
    private readonly ScannerScope _scope;
    private readonly UserSession _user;
    private readonly ScanRequest _req;
    private Dictionary<int, string> _displayMap;
    private List<BarcodeFormatModel> _displayFormats;
    private List<(BarcodeFormatModel Fmt, List<string> Codes, decimal? Qty)> _supplierHits = new();
    private string _lookupNote;

    // โหมดหลังปรับตามคลัง / สิทธิ์ (เหมือน setter ของ IsScanOutMode / IsReturnMode / IsRemainderMode)
    private bool IsScanOutMode, IsReturnMode, IsRemainderMode, IsTestMode;

    public ScanProcessor(ScannerScope scope, ScanRequest req)
    {
        _scope = scope; _user = scope.User; _req = req;
        var m = EffectiveModes(scope, req.Out, req.Return, req.Remainder, req.Test);
        IsScanOutMode = m.Out; IsReturnMode = m.Return; IsRemainderMode = m.Remainder; IsTestMode = m.Test;
    }

    public static (bool Out, bool Return, bool Remainder, bool Test) EffectiveModes(ScannerScope scope, bool isOut, bool isReturn, bool remainder, bool test)
    {
        if (scope.NotAssigned) return (false, false, false, false);
        if (scope.IsScanOutOnlyUser) isOut = true;
        // คืนเหล็กเป็นการรับเข้า ใช้พร้อมกับโหมดสแกนออกไม่ได้ (และคืนเหล็กกรอกจำนวนเองอยู่แล้ว ปิดโหมดเศษ)
        if (isReturn) { if (!scope.IsScanOutOnlyUser) isOut = false; remainder = false; }
        var list = scope.ScopeStocks;
        if (list.Count > 0)
        {
            bool anyIn = list.Any(s => s.CanScanIn), anyOut = list.Any(s => s.CanScanOut);
            if (!anyIn && anyOut) isOut = true;
            else if (!anyOut && isOut && !scope.IsScanOutOnlyUser) isOut = false;
            if (isReturn && !list.Any(ScannerScope.SupportsReturn)) isReturn = false;
        }
        if (isOut) isReturn = false;
        return (isOut, isReturn, remainder, test);
    }

    private string Uid => _user.UserId;
    private bool IsMultiScope => _scope.IsMultiScope;
    private StockModel SelectedStock => _scope.SelectedStock;
    private List<StockModel> ScopeStocks => _scope.ScopeStocks;
    private List<BarcodeFormatModel> _allFormats => _scope.Formats;
    private string LookupNoteText => string.IsNullOrEmpty(_lookupNote) ? "" : "\n" + _lookupNote;

    public ScanResult Process()
    {
        string inputCode = _req.Barcode;
        if (string.IsNullOrWhiteSpace(inputCode) || _user == null) return new ScanResult { Kind = "Ignored" };

        // 🔒 ยังไม่ได้กำหนดคลังสแกน -> ไม่บันทึกอะไร แจ้งให้ติดต่อ Admin
        if (_scope.NotAssigned)
            return new ScanResult { Kind = "Locked", Title = "NO SCAN STOCK", Message = ScannerSetupService.WithContacts($"ยังไม่ได้กำหนดคลังสแกนให้ {Uid}\nกรุณาติดต่อ Admin") };

        if (_req.Move) return ProcessMove(inputCode);
        if (_req.ReadyOut)
        {
            if (!IsTestMode && !_user.CanReadyOut)
                return new ScanResult { Kind = "Denied", Title = "ACCESS DENIED", Message = "คุณไม่มีสิทธิ์ READY OUT (ใช้ได้เฉพาะ TEST MODE)" };
            return ProcessReadyOutScan(inputCode);
        }

        if (IsReturnMode)
        {
            if (!IsTestMode && !_user.CanScanReturn)
                return new ScanResult { Kind = "Denied", Title = "ACCESS DENIED", Message = "คุณไม่มีสิทธิ์รับคืน (ใช้ได้เฉพาะ TEST MODE)" };
            return ProcessReturnScan(inputCode);
        }

        // 🔐 VIEW อย่างเดียวสแกนจริงไม่ได้ (TEST MODE ได้)
        if (!IsTestMode && !(IsScanOutMode ? _user.CanViewScanOut : _user.CanViewScanIn))
            return new ScanResult { Kind = "Denied", Title = "ACCESS DENIED", Message = IsScanOutMode ? "คุณไม่มีสิทธิ์สแกนออก (ใช้ได้เฉพาะ TEST MODE)" : "คุณไม่มีสิทธิ์สแกนเข้า (ใช้ได้เฉพาะ TEST MODE)" };

        string finalSearchCode = inputCode.Trim();
        string rawBarcodeFull = finalSearchCode;
        string uid = Uid;

        bool isOut = IsScanOutMode;
        bool multiScope = IsMultiScope;
        var stock = SelectedStock;
        if (stock == null && !multiScope)
            return ScanResult.Warn("กรุณาเลือกคลัง (STOCK) ก่อนแสกน");

        // ✅ QR ที่พิมพ์จากหน้า Pick List (TicketNo | MaterialCode | WorkOrder | LotNo | JobName | Qty)
        bool isPackingCardScan = PackingCardBarcodeParser.TryParse(finalSearchCode, out string packingMaterialCode, out decimal packingQty);

        // ✅ ป้าย Supplier ตามรูปแบบที่ตั้งไว้ใน Nexus.BarcodeFormats
        List<string> supplierCodes = null;
        decimal? supplierQty = null;
        BarcodeFormatModel supplierFmt = null;
        string supplierRaw = finalSearchCode;
        if (!isPackingCardScan)
            supplierFmt = MatchSupplier(finalSearchCode, multiScope ? null : stock, out supplierCodes, out supplierQty, !isOut);
        bool isSupplierScan = supplierFmt != null;

        if (isPackingCardScan) finalSearchCode = packingMaterialCode;
        else if (isSupplierScan) finalSearchCode = supplierCodes[0];
        else finalSearchCode = SysQrCode(finalSearchCode, multiScope ? null : stock);   // ▣ QR ระบบ

        // ⏸ ป้ายที่ต้องตัดคลังต้นทาง: ค้างอยู่ใน NOT DEDUCTED แล้ว = ไม่รับซ้ำ / สินค้ายังไม่ลงทะเบียน = เก็บเป็น NOT DEDUCTED
        if (isSupplierScan && !isOut && !IsTestMode && !IsRemainderMode && DbSchema.HasMissStatus && DeductSourceFor(supplierFmt) is int holdSrc)
        {
            string cNo = null, mom = null;
            CoilFormatFor(supplierFmt)?.ReadCoil(supplierRaw, out cNo, out mom);
            if (_scanService.HasPendingMiss(cNo, rawBarcodeFull))
                return ScanResult.Err($"ป้ายนี้ค้างอยู่ที่ NOT DEDUCTED แล้ว (รอดำเนินการ)\nรอผู้มีสิทธิ์ APPROVE ของ Multi-Scanner\n\nCode: {rawBarcodeFull}");
            var known = FindPartByCodes(supplierFmt, supplierCodes);
            if (known == null)
            {
                var target = multiScope ? ScopeStocks.FirstOrDefault(s => s.StkId != holdSrc && s.InSupplier && StockAcceptsLabel(s, supplierFmt)) : stock;
                if (target != null && target.StkId != holdSrc)
                {
                    decimal q = Qty.Round(supplierQty ?? 0, target.AllowDecimal);
                    var lbl = new ScanService.CoilLabel { CoilNo = cNo, MotherCoil = mom };
                    _scanService.AddPendingMiss(target.StkId, holdSrc, null, lbl, q, 0, "NO_PRODUCT", rawBarcodeFull, uid, supplierFmt.FmtId);
                    LogService.WriteLog(uid, "NOT_DEDUCTED_PENDING", $"{target.Code} | NO PRODUCT | Coil {cNo} | Master {mom} | Label {Qty.Plain(q)} | {rawBarcodeFull}", supplierCodes.FirstOrDefault());
                    return new ScanResult
                    {
                        Kind = "Held", Title = "NOT DEDUCTED", RefreshDeduct = true,
                        Message = $"⏸ ยังไม่รับเข้า {target.Code}\nไม่พบ PD CODE ของป้ายนี้ในระบบ\n\nเก็บไว้ที่ NOT DEDUCTED (รอดำเนินการ) แล้ว\nรอผู้มีสิทธิ์ APPROVE ของ Multi-Scanner ลงทะเบียน / รับเข้า\n\nCode: {rawBarcodeFull}"
                    };
                }
            }
        }

        // 🏬 สแกนร่วมหลายคลัง / AUTO: ระบบหาคลังของสินค้านี้เอง (ถามให้เลือกถ้าอยู่หลายคลัง)
        if (multiScope)
        {
            var codes = isSupplierScan ? supplierCodes : new List<string> { finalSearchCode };
            var resolved = ResolveStock(isOut, isPackingCardScan, supplierFmt, codes, rawBarcodeFull, out var stop);
            if (stop != null) return stop;
            stock = resolved;
        }

        // 🏷️ หลายรูปแบบในคลังเดียว: ใช้รูปแบบที่ผูกกับคลังนี้
        if (isSupplierScan)
        {
            FormatForStock(stock, ref supplierFmt, ref supplierCodes, ref supplierQty);
            finalSearchCode = supplierCodes[0];
        }

        // 🚦 ตรวจช่องทางแสกนตามการตั้งค่าคลัง
        string channelError = CheckChannel(stock, isOut, isPackingCardScan, supplierFmt);
        if (channelError != null) return ScanResult.Err(channelError + $"\n\nCode: {rawBarcodeFull}");

        // 👷 EMPLOYEE ID / DEPARTMENT
        string whoError = CheckWho(stock, out ScanService.ScanWho who, out string focus);
        if (whoError != null)
        {
            var w = ScanResult.Warn(whoError + $"\n\nCode: {rawBarcodeFull}", focus == "layout" ? "SCAN LAYOUT FIRST" : "EMPLOYEE / DEPARTMENT");
            w.Focus = focus;
            return w;
        }

        // 🧲 ทะเบียน Coil: เลข Coil ลูก / แม่ จากป้าย + กันสแกนลูกเดิมซ้ำ
        ScanService.CoilLabel coil = null;
        string coilNote = null;
        var coilFmt = isSupplierScan ? CoilFormatFor(supplierFmt) : null;
        if (isSupplierScan && stock.CountCoil && coilFmt != null)
        {
            coilFmt.ReadCoil(supplierRaw, out string coilNo, out string mother);
            coil = new ScanService.CoilLabel { CoilNo = coilNo, MotherCoil = mother };
            if (coil.HasCoilNo && !IsRemainderMode)
            {
                var st = _scanService.FindCoil(coil.CoilNo);
                string err = null;
                if (!isOut && st != null && st.Status == "IN" && st.StockId == stock.StkId)
                    err = $"Coil {coil.CoilNo} อยู่ในคลัง {stock.Code} แล้ว (สแกนซ้ำ) - ไม่บันทึก";
                else if (isOut && st != null && st.Status == "OUT")
                    err = $"Coil {coil.CoilNo} จ่ายออกไปแล้ว - ไม่บันทึก";
                else if (isOut && st != null && st.Status == "IN" && st.StockId != stock.StkId)
                    err = $"Coil {coil.CoilNo} อยู่ที่คลัง {st.StockCode} ไม่ใช่คลัง {stock.Code} - ไม่บันทึก";
                // TEST MODE ไม่บันทึกอะไรอยู่แล้ว: เช็คซ้ำ / ผิดคลังที่มีผลเฉพาะตอนบันทึกจริง = แจ้งเป็นข้อมูล แล้วจำลองผลต่อ
                if (err != null && IsTestMode) { coilNote = "ℹ " + err.Replace(" - ไม่บันทึก", "") + "\n(ถ้าสแกนจริงจะไม่บันทึก)"; err = null; }
                if (err != null) return ScanResult.Err(err + $"\n\nCode: {rawBarcodeFull}");
                // สแกนออกแต่ Coil ไม่อยู่ในทะเบียน: ยอดคลังถูกตัดแต่ไม่มี Coil ถูกตัด (สแกนเข้ามีป้ายทะเบียนให้อยู่แล้ว)
                if (isOut && st == null && DbSchema.HasCoilRegister && coilNote == null)
                    coilNote = $"Coil {coil.CoilNo} ไม่อยู่ในทะเบียน Coil ของคลัง {stock.Code}\nตัดยอดสินค้าแล้ว แต่ไม่มี Coil ถูกตัดออกจากทะเบียน";
            }
        }

        ScanService.DeductResult deductResult = null;
        bool remainder = IsRemainderMode;

        _lookupNote = null;
        var part = isSupplierScan ? FindPartByCodes(supplierFmt, supplierCodes) : _scanService.GetPartByScan(finalSearchCode);        ScanItemModel result = null;
        if (part != null)
        {
            bool dec = stock.AllowDecimal;
            decimal originalQty = Qty.Round(isPackingCardScan ? packingQty
                            : (isSupplierScan && supplierQty.HasValue) ? supplierQty.Value
                            : part.Qty, dec);

            // 🔢 สแกนเศษ: กรอกจำนวนเอง (ไม่ใช้ Pack Size / จำนวนบนป้าย) และไม่นับกล่อง
            if (remainder)
            {
                if (_req.EnteredQty == null)
                    return new ScanResult
                    {
                        Kind = "NeedQty", Title = "REMAINDER QTY", QtyDecimal = dec,
                        Message = $"{(isOut ? "สแกนออก (เศษ)" : "สแกนเข้า (เศษ)")}  •  {stock.Code}\n{part.PartCode}  {part.PartName}\n\nกรอกจำนวนเศษ (Pack Size {Qty.Plain(originalQty)})",
                        Candidates = new List<StockChoiceDto> { new() { StkId = stock.StkId, Code = stock.Code, Name = stock.Name } }
                    };
                if (_req.EnteredQty.Value <= 0) return new ScanResult { Kind = "Ignored" };   // กดยกเลิก = ไม่บันทึก ไม่แจ้ง error
                originalQty = Qty.Round(_req.EnteredQty.Value, dec);
            }

            // 🛑 จำนวน 0 -> ไม่บันทึก
            if (originalQty <= 0)
                return ScanResult.Err($"[ไม่บันทึก] จำนวนเป็น 0\n{part.PartCode}  {part.PartName}\n(Pack Size = 0 หรือป้ายอ่านได้ไม่ครบ - กรุณาแสกนใหม่)\n\nCode: {rawBarcodeFull}");

            if (IsTestMode)
            {
                part.Qty = originalQty;
                result = part;
            }
            else
            {
                // 📷 ต่อท้าย QR ที่บันทึก (DATE / REF / RUNNING ที่ Admin ตั้งให้คลังนี้) - ทุกสถานะ (IN / OUT / RETURN) ด้วย QR ระบบ / รหัสสินค้า
                //    รูปแบบป้าย Supplier ที่ไม่ได้ตั้ง STARTS WITH อ่าน QR ระบบของคลังได้ด้วย -> QR ที่ตรงรูปแบบ QR ของคลังยังต่อท้ายให้
                if (!isPackingCardScan && (!isSupplierScan || (string.IsNullOrWhiteSpace(supplierFmt.MatchStart) && IsOwnQr(rawBarcodeFull, stock))))
                    rawBarcodeFull = WithQrSuffix(rawBarcodeFull, stock, part);
                int? deductFrom = isSupplierScan ? DeductSourceFor(supplierFmt) : null;
                // STORE-FG (StorePC) is never cut / cut from automatically: that path does not write StorePC -> plain IN
                bool useDeduct = !isOut && deductFrom.HasValue && deductFrom.Value != stock.StkId && !stock.WritesStorePc
                                 && !new StockService().GetStocks().Any(s => s.StkId == deductFrom.Value && s.WritesStorePc);
                bool isSaved;
                if (useDeduct)
                {
                    deductResult = _scanService.UpdateStockWithDeduct(part.PartId, part.PartCode, part.PartACode, originalQty, uid, rawBarcodeFull, stock, deductFrom.Value, remainder, coil,
                                                                      holdPending: DbSchema.HasMissStatus, formatId: supplierFmt?.FmtId, who: who);
                    isSaved = deductResult.Saved;
                    if (deductResult.Held) { part.Qty = originalQty; result = part; isSaved = false; }
                }
                else
                {
                    isSaved = isOut
                        ? _scanService.UpdateStockOut(part.PartId, part.PartCode, part.PartACode, originalQty, uid, rawBarcodeFull, stock, remainder, coil, who)
                        : _scanService.UpdateStock(part.PartId, part.PartCode, part.PartACode, originalQty, uid, rawBarcodeFull, "IN", stock, remainder, coil, who);
                }
                if (isSaved)
                {
                    string logRef = stock.IsMain ? rawBarcodeFull : $"{rawBarcodeFull} | STOCK: {stock.Code}";
                    if (remainder) logRef += " | REMAINDER";
                    if (deductResult != null)
                        logRef += $" | DEDUCT {deductResult.SourceCode}{(deductResult.MatchedByBin ? $" ({deductResult.SourcePartCode} {deductResult.MatchedHow})" : "")}: {deductResult.Deducted} (bal {deductResult.SourceBefore}->{deductResult.SourceAfter})";
                    if (coil?.HasCoilNo == true) logRef += $" | COIL {coil.CoilNo}";
                    if (who != null) logRef += who.LogText;
                    LogService.WriteScanLog(uid, isOut ? "SCAN_OUT" : "SCAN_IN", part.PartCode, part.PartACode, originalQty, logRef);
                    part.Qty = originalQty;
                    part.Layout = who?.Layout;
                    result = part;
                }
            }
        }

        // ⏸ ตัด Master Coil ในคลังต้นทางไม่ได้ / ไม่ครบ -> ไม่รับเข้า ค้างไว้ที่ NOT DEDUCTED
        if (deductResult?.Held == true && result != null)
        {
            string why = deductResult.MatchedHow == null
                ? $"ไม่พบ Master Coil {deductResult.MotherCoil} ใน {deductResult.SourceCode}"
                : $"Master Coil {deductResult.MotherCoil} ใน {deductResult.SourceCode} เหลือ {Qty.Plain(deductResult.MotherBefore ?? deductResult.SourceBefore)} KG (ป้าย {Qty.Plain(deductResult.RequestedQty)} KG)";
            LogService.WriteLog(uid, "NOT_DEDUCTED_PENDING", $"{stock.Code} <- {deductResult.SourceCode} | Coil {coil?.CoilNo} | {why} | {rawBarcodeFull}", result.PartCode);
            return new ScanResult
            {
                Kind = "Held", Title = "NOT DEDUCTED", RefreshDeduct = true,
                Message = $"⏸ ยังไม่รับเข้า {stock.Code}\n{why}\n\n{result.PartCode}  Coil {coil?.CoilNo}\nจำนวนบนป้าย: {Qty.Plain(deductResult.RequestedQty)}\n\nเก็บไว้ที่ NOT DEDUCTED (รอดำเนินการ) แล้ว\nรอผู้มีสิทธิ์ APPROVE ของ Multi-Scanner"
            };
        }

        if (result == null)
        {
            return isOut
                ? ScanResult.Err($"[ระงับการทำรายการ] ไม่พบข้อมูลสินค้า หรือ สินค้าในระบบไม่เพียงพอสำหรับจ่ายออก (คลัง {stock.Code} มีไม่พอ)\nCode: {finalSearchCode}{LookupNoteText}")
                : ScanResult.Err($"[รายการไม่สำเร็จ] ไม่พบข้อมูลสินค้าในระบบ หรือบาร์โค้ดยังไม่ได้ลงทะเบียน\nCode: {finalSearchCode}{LookupNoteText}");
        }

        var newItem = NewItem(result, stock, IsTestMode ? "TEST" : (isOut ? "OUT" : "IN"), rawBarcodeFull);
        var res = new ScanResult { Kind = IsTestMode ? "Test" : "Saved", Item = ScanRowDto.From(newItem) };

        if (coilNote != null)
        {
            res.Title = IsTestMode ? "TEST INFO" : "COIL NOT REGISTERED";
            res.Message = coilNote;
            if (!IsTestMode) res.Kind = "SavedWarning";
        }

        // ⚠ / ✅ ผลการตัดคลังต้นทาง
        if (deductResult != null && deductResult.Short && deductResult.MotherCoil != null)
        {
            string why = deductResult.MatchedHow == null
                ? $"ไม่พบ Master Coil {deductResult.MotherCoil} ใน {deductResult.SourceCode}\n(ยังไม่ได้ลงทะเบียน หรือใช้หมดแล้ว) จึงไม่ได้ตัดยอด"
                : $"Master Coil {deductResult.MotherCoil} ใน {deductResult.SourceCode} เหลือ {Qty.Plain(deductResult.MotherBefore ?? deductResult.SourceBefore)} KG\nตัดได้ {Qty.Plain(deductResult.Deducted)} KG";
            res.Title = "MASTER COIL";
            res.Message = $"{why}\n\n{result.PartCode}  Coil {coil?.CoilNo}\nจำนวนบนป้าย: {Qty.Plain(deductResult.RequestedQty)}\n\n" +
                          $"รับเข้า {stock.Code} เต็มจำนวนแล้ว กรุณาตรวจสอบ {deductResult.SourceCode}" +
                          (DbSchema.HasDeductMisses ? "\nเก็บไว้ที่ปุ่ม NOT DEDUCTED แล้ว" : "");
            res.Kind = "SavedWarning";
            LogService.WriteLog(uid, "NOT_DEDUCTED",
                $"{stock.Code} <- {deductResult.SourceCode} | Coil {coil?.CoilNo} | Master {deductResult.MotherCoil} | Label {Qty.Plain(deductResult.RequestedQty)} | Cut {Qty.Plain(deductResult.Deducted)} | " +
                (deductResult.MatchedHow == null ? "master coil not found" : $"master coil had {Qty.Plain(deductResult.MotherBefore ?? 0)}"), result.PartCode);
            res.RefreshDeduct = true;
        }
        else if (deductResult != null && !deductResult.Short && deductResult.Deducted > 0)
        {
            string from = deductResult.MatchedHow == "MASTER COIL" && deductResult.MotherBefore.HasValue
                ? $"Master Coil {deductResult.MotherCoil}  {Qty.Plain(deductResult.MotherBefore.Value)} → {Qty.Plain(deductResult.MotherBefore.Value - deductResult.Deducted)} KG"
                : deductResult.MatchedHow == "COIL" ? $"ย้าย Coil {coil?.CoilNo} ออกจาก {deductResult.SourceCode}"
                : $"{deductResult.SourcePartCode}";
            res.Toast = ($"OUT {deductResult.SourceCode}  -{Qty.Plain(deductResult.Deducted)} KG", $"{from}\n{deductResult.SourcePartCode}  คงเหลือ {Qty.Plain(deductResult.SourceAfter)}", true);
            LogService.WriteLog(uid, "DEDUCT_SOURCE",
                $"{stock.Code} <- {deductResult.SourceCode} -{Qty.Plain(deductResult.Deducted)} | Coil {coil?.CoilNo} | {from} | {deductResult.SourcePartCode} balance {Qty.Plain(deductResult.SourceAfter)}", deductResult.SourcePartCode);
            res.RefreshDeduct = true;
        }
        else if (deductResult != null && deductResult.Short)
        {
            res.Kind = "SavedWarning";
            res.Title = "SOURCE STOCK SHORT";
            res.Message = $"ยอดใน {deductResult.SourceCode} ไม่พอสำหรับรายการนี้\n\n" +
                          $"{result.PartCode}\nจำนวนบนป้าย: {Qty.Plain(deductResult.RequestedQty)}\n" +
                          $"มีใน {deductResult.SourceCode}: {Qty.Plain(deductResult.SourceBefore)}  (ตัดได้ {Qty.Plain(deductResult.Deducted)})\n\n" +
                          $"รับเข้า {stock.Code} เต็มจำนวน {Qty.Plain(deductResult.RequestedQty)} แล้ว กรุณาตรวจสอบยอด {deductResult.SourceCode}";
        }
        return res;
    }

    // 📍 MOVE LOCATION: ป้าย Coil (Number Coil) -> ย้ายตำแหน่งจัดเก็บไปที่ Layout ที่สแกนไว้ · สิทธิ์ = เหมือนสแกนเข้าของคลังนั้น · TEST = จำลอง ไม่บันทึก
    private ScanResult ProcessMove(string inputCode)
    {
        string raw = inputCode.Trim(), layout = (_req.Layout ?? "").Trim();
        if (!DbSchema.HasLayout || (!IsTestMode && !DbSchema.HasCoilMoveLayout))
            return ScanResult.Err("MOVE LOCATION ยังใช้ไม่ได้ (ฐานข้อมูลยังไม่ได้รัน 65_CoilMoves_Layout.sql)\nกรุณาติดต่อ Admin");
        if (!IsTestMode && !_user.CanViewScanIn)
            return new ScanResult { Kind = "Denied", Title = "ACCESS DENIED", Message = "คุณไม่มีสิทธิ์ย้ายตำแหน่ง (ใช้สิทธิ์เดียวกับสแกนเข้า - ใช้ได้เฉพาะ TEST MODE)" };
        if (layout.Length == 0)
        {
            var w = ScanResult.Warn("กรุณาสแกน QR LAYOUT (ตำแหน่งปลายทาง) ก่อน แล้วค่อยสแกนป้าย Coil ที่ต้องการย้าย", "SCAN LAYOUT FIRST");
            w.Focus = "layout";
            return w;
        }
        if (layout.Length > 120) layout = layout[..120];

        // เลข Coil: จากป้าย Supplier ตามรูปแบบที่ตั้งไว้ · ไม่ตรงรูปแบบใดเลย = ใช้ข้อความที่สแกนเป็นเลข Number Coil
        string coilNo = null;
        var fmt = MatchSupplier(raw, null, out _, out _);
        var coilFmt = CoilFormatFor(fmt);
        if (coilFmt != null) coilFmt.ReadCoil(raw, out coilNo, out _);
        if (string.IsNullOrWhiteSpace(coilNo)) coilNo = raw;

        var st = _scanService.FindCoil(coilNo);
        if (st == null) return ScanResult.Err($"ไม่พบ Coil {coilNo} ในทะเบียน - ไม่ย้าย\n\nCode: {raw}");
        if (st.Status != "IN") return ScanResult.Err($"Coil {coilNo} จ่ายออกไปแล้ว - ไม่ย้าย\n\nCode: {raw}");
        var stock = ScopeStocks.FirstOrDefault(s => s.StkId == st.StockId);
        if (stock == null || !stock.CanScanIn) return ScanResult.Err($"Coil {coilNo} อยู่ที่คลัง {st.StockCode} ซึ่งไม่ได้อยู่ในสิทธิ์สแกนเข้าของคุณ - ไม่ย้าย\n\nCode: {raw}");
        if (!_scope.AskLayout.Contains(stock.StkId)) return ScanResult.Err($"คลัง {stock.Code} ไม่ได้เปิดใช้ LAYOUT - ไม่ย้าย\n\nCode: {raw}");

        // 📦 PLATE S1–S9 เต็ม (3 แพ็ค) -> ย้ายเข้าไม่ได้ (ไม่นับ Coil ตัวนี้เองถ้าอยู่ตำแหน่งนี้อยู่แล้ว)
        if (new LayoutService().PlateLoad(layout, st.CoilId) is { } pl && pl.Count >= LayoutService.PlateCap)
            return ScanResult.Warn($"ตำแหน่ง {pl.Loc} เต็มแล้ว ({pl.Count}/{LayoutService.PlateCap} แพ็ค)\nกรุณาสแกน QR ตำแหน่งอื่น เช่น S ช่องถัดไป\n\nCode: {raw}", "LAYOUT FULL");

        var (partCode, partName) = _scanService.PartLabel(st.PartId);
        if (!IsTestMode)
        {
            _scanService.MoveCoilLayout(st, layout, Uid);
            LogService.WriteLog(Uid, "MOVE_LOCATION", $"{stock.Code} | Coil {coilNo} -> {layout}", partCode);
        }
        var item = NewItem(new ScanItemModel { PartId = st.PartId, PartCode = partCode, PartName = partName, Qty = 0, Layout = layout }, stock, IsTestMode ? "TEST" : "MOVE", raw);
        return new ScanResult
        {
            Kind = IsTestMode ? "Test" : "Saved", Item = ScanRowDto.From(item),
            Toast = ($"📍 MOVE {coilNo}", $"→ {layout}\n{partCode}  ({stock.Code}){(IsTestMode ? " (TEST)" : "")}", true)
        };
    }

    // 🔄 โหมดคืนเหล็ก
    private ScanResult ProcessReturnScan(string inputCode)
    {
        string rawBarcodeFull = inputCode.Trim();
        string uid = Uid;
        var stock = SelectedStock;
        if (stock == null && !IsMultiScope) return ScanResult.Warn("กรุณาเลือกคลัง (STOCK) ก่อนแสกน");

        var codes = ExtractReturnScanCodes(rawBarcodeFull, out BarcodeFormatModel matchedFmt);
        string code = codes[0];

        if (stock == null)
        {
            var resolved = ResolveStock(false, false, matchedFmt, codes, rawBarcodeFull, out var stop, allowShare: false);   // RETURN: never into a coating (share) stock
            if (stop != null) return stop;
            stock = resolved;
        }

        string channelError = CheckChannel(stock, false, false, matchedFmt);
        if (channelError != null) return ScanResult.Err(channelError + $"\n\nCode: {rawBarcodeFull}");

        string whoError = CheckWho(stock, out ScanService.ScanWho who, out string focus);
        if (whoError != null)
        {
            var w = ScanResult.Warn(whoError + $"\n\nCode: {rawBarcodeFull}", focus == "layout" ? "SCAN LAYOUT FIRST" : "EMPLOYEE / DEPARTMENT");
            w.Focus = focus;
            return w;
        }

        var part = FindPartByCodes(matchedFmt, codes);
        if (part == null) return ScanResult.Err($"[รายการไม่สำเร็จ] ไม่พบข้อมูลสินค้าในระบบสำหรับคืนเหล็ก\nCode: {code}{LookupNoteText}");

        string mode = NormQtyMode(_req.ReturnMode);
        // BOXES / ALL (multi-row) only at the one-stock flow STORE-OUTS; any other stock = PACK as before
        if ((mode == "BOXES" || mode == "ALL") && (!stock.IsSelfFlow || stock.IsMain)) mode = "PACK";
        decimal? pack = _scanService.PackSizeOf(part.PartId);
        decimal all = 0;
        if (mode == "ALL")
        {
            all = FlowNow(stock, part.PartId).Sent;   // sent OUT - RETURN (same sums as the Store page)
            if (all <= 0) return ScanResult.Warn($"ไม่มียอดค้างรับกลับ (รับกลับครบแล้ว)\n{part.PartCode}\n\nCode: {rawBarcodeFull}");
        }
        var (rows, ask, warn) = QtyRows(mode, pack, _req.EnteredQty, all, stock.AllowDecimal, "จำนวนที่รับคืน");
        if (warn != null) return ScanResult.Warn(warn + $"\n\nCode: {rawBarcodeFull}");
        if (ask != null)
            return new ScanResult
            {
                Kind = "NeedQty", QtyDecimal = ask == "BOX" ? false : stock.AllowDecimal, PackSize = pack, QtyUnit = ask,
                // one-stock flow (STORE-OUTS): RETURN = back from the subcontractor, ready to use
                Title = stock.IsSelfFlow ? "รับกลับจากผู้รับจ้าง (พร้อมใช้งาน)" : "คืนเหล็กเข้าคลัง",
                Message = $"{part.PartName}\nProduct Code: {part.PartCode}\n\n" + (ask == "BOX" ? $"กรอกจำนวนกล่องที่รับกลับ (กล่องละ {Qty.Text(pack ?? 0, stock.AllowDecimal)})"
                          : stock.IsSelfFlow ? $"เลือกจำนวนที่รับกลับ {stock.Code}" : "เลือกจำนวนที่รับคืนเข้าคลัง"),
                Candidates = new List<StockChoiceDto> { new() { StkId = stock.StkId, Code = stock.Code, Name = stock.Name } }
            };

        if (!IsTestMode)
        {
            // 📷 ต่อท้าย QR (DATE / REF / RUNNING) เหมือนสแกนเข้า / ออก - ป้าย Supplier ที่ตั้ง STARTS WITH = ไม่ต่อ · 1 กล่อง = 1 รายการ = running ของตัวเอง
            bool suffix = matchedFmt == null || (string.IsNullOrWhiteSpace(matchedFmt.MatchStart) && IsOwnQr(rawBarcodeFull, stock));
            var db = rows.Select(q => new ScanService.StockRow(q, suffix ? WithQrSuffix(rawBarcodeFull, stock, part) : rawBarcodeFull, "RETURN", stock)).ToList();
            if (!_scanService.UpdateStockRows(part.PartId, part.PartACode, uid, db, who: who)) return ScanResult.Err("บันทึกการคืนเหล็กไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
            string returnRef = ((stock.IsMain ? "" : $"STOCK: {stock.Code}") + (who?.LogText ?? "")).TrimStart(' ', '|');
            foreach (var r in db) LogService.WriteScanLog(uid, "SCAN_RETURN", part.PartCode, part.PartACode, r.Qty, returnRef.Length == 0 ? null : returnRef);
        }

        return RowsResult(part, stock, IsTestMode ? "TEST" : "RETURN", inputCode, who, rows, "รับกลับ " + RowsText(mode, rows, stock.AllowDecimal));
    }

    // ---- quantity modes of RETURN / READY OUT (นนท์ 2026-12-12): every box = its own scan row, exactly like scanning each box one by one
    public const int MaxRowsPerScan = 200;   // each row = full scan write (+ IN at STORE-WIP) in one transaction
    public static string NormQtyMode(string mode)
    {
        string m = (mode ?? "").Trim().ToUpperInvariant();
        return m == "BOXES" || m == "PACK" || m == "ALL" ? m : "TYPE";
    }
    // rows of one request: BOXES = entered boxes x pack · PACK = 1 pack (typed qty wins) · ALL = `all` as full packs + 1 remainder row (no pack = 1 row) · TYPE = typed qty
    // Ask = NeedQty unit ("BOX" box count / "PCS" pieces) · Warn = Thai message, nothing written
    public static (List<decimal> Rows, string Ask, string Warn) QtyRows(string mode, decimal? pack, decimal? entered, decimal all, bool allowDecimal, string what = "จำนวน")
    {
        string tooMany = $"ทำได้สูงสุด {MaxRowsPerScan} กล่อง (รายการ) ต่อครั้ง - กรุณาแบ่งทำหลายครั้ง";
        var rows = new List<decimal>();
        bool oddPack = pack != null && !allowDecimal && pack.Value != decimal.Truncate(pack.Value);   // e.g. 2.5 on a whole-number stock
        switch (NormQtyMode(mode))
        {
            case "BOXES":
                if (pack == null) return (null, null, "สินค้านี้ไม่มี Pack Size - กรุณาเลือกจำนวนแบบอื่น (PACK / TYPE)");
                if (oddPack) return (null, null, "Pack Size เป็นทศนิยม แต่คลังนี้นับจำนวนเต็ม - กรุณาเลือก TYPE แล้วกรอกจำนวนเอง");
                if (entered == null) return (null, "BOX", null);
                if (entered <= 0) return (null, null, "จำนวนกล่องต้องมากกว่า 0");
                if (entered != decimal.Truncate(entered.Value)) return (null, null, "จำนวนกล่องต้องเป็นจำนวนเต็ม");
                if (entered > MaxRowsPerScan) return (null, null, tooMany);
                for (int i = 0; i < entered; i++) rows.Add(Qty.Round(pack.Value, allowDecimal));
                return (rows, null, null);
            case "ALL":
                if (all <= 0) return (null, null, "ไม่มียอดให้ทำรายการ");
                if (pack == null || oddPack) return (new List<decimal> { Qty.Round(all, allowDecimal) }, null, null);
                decimal full = decimal.Floor(all / pack.Value), rest = Qty.Round(all - full * pack.Value, allowDecimal);
                if (full + (rest > 0 ? 1 : 0) > MaxRowsPerScan) return (null, null, tooMany);
                for (int i = 0; i < full; i++) rows.Add(Qty.Round(pack.Value, allowDecimal));
                if (rest > 0) rows.Add(rest);
                return (rows, null, null);
            default:   // PACK / TYPE: one row
                if (entered == null && oddPack && NormQtyMode(mode) == "PACK") return (null, "PCS", null);   // as before: decimal pack on a whole-number stock = ask
                decimal? q = ReadyOutQty(mode, pack, entered);
                if (q == null) return (null, "PCS", null);
                if (q > 1_000_000) return (null, null, $"{what}มากเกินไป (สูงสุด 1,000,000)");
                if (q <= 0) return (null, null, $"{what}ต้องมากกว่า 0");
                rows.Add(Qty.Round(q.Value, allowDecimal));
                return (rows, null, null);
        }
    }
    private static string RowsText(string mode, List<decimal> rows, bool dec) =>
        (NormQtyMode(mode) == "BOXES" ? $"{rows.Count} กล่อง" : $"ทั้งหมด {Qty.Text(rows.Sum(), dec)}") + $" ({rows.Count} รายการ)";

    // one-stock flow now: Sent = OUT - RETURN · Ready = RETURN - READYOUT (StoreProductService sums)
    private static (decimal Sent, decimal Ready) FlowNow(StockModel stock, int partId)
    {
        using var conn = new Microsoft.Data.SqlClient.SqlConnection(global::Nexus.Core.GlobalConfig.ConnStr);
        conn.Open();
        var sm = StoreProductService.LoadFlowSums(conn, stock.StkId, stock.StkId).TryGetValue(partId, out var x) ? x : default;
        var (_, sent, ready) = StoreProductService.FlowOf(0, sm.Out, sm.In);
        return (sent, ready);
    }

    // result of a RETURN / READY OUT request: Item = first row, Items = every row (only when more than one) + Thai summary message
    private ScanResult RowsResult(ScanItemModel part, StockModel stock, string status, string raw, ScanService.ScanWho who, List<decimal> rows, string msg)
    {
        part.Qty = rows[0];
        part.Layout = who?.Layout;
        var item = NewItem(part, stock, status, raw);
        var dtos = rows.Select(q => { var d = ScanRowDto.From(item); d.Qty = q; return d; }).ToList();
        return new ScanResult { Kind = IsTestMode ? "Test" : "Saved", Item = dtos[^1], Items = dtos.Count > 1 ? dtos : null, Message = dtos.Count > 1 ? msg : null };
    }

    // READY OUT destinations (fixed list): a stock code, or PRODUCTION = leaves the stores (no receiving stock)
    public const string ReadyDestProduction = "PRODUCTION";
    public static readonly string[] ReadyDests = { "STORE-WIP", ReadyDestProduction };   // STORE-FG removed (นนท์ 2026-12-12)
    public static string NormReadyDest(string dest)
    {
        string d = (dest ?? "").Trim().ToUpperInvariant();
        return Array.IndexOf(ReadyDests, d) >= 0 ? d : null;
    }
    // qty of one READY OUT scan: typed qty wins, else PACK = pack size · null = ask (NeedQty)
    public static decimal? ReadyOutQty(string mode, decimal? packSize, decimal? entered) =>
        entered ?? (string.Equals(mode, "PACK", StringComparison.OrdinalIgnoreCase) && packSize > 0 ? packSize : null);

    // 📤 READY OUT (one-stock flow STORE-OUTS): take the ready amount (RETURN - READYOUT) out, optionally receive it into STORE-WIP
    private ScanResult ProcessReadyOutScan(string inputCode)
    {
        IsScanOutMode = true; IsReturnMode = false; IsRemainderMode = false;   // out-type: LAYOUT not forced (CheckWho)
        string rawBarcodeFull = inputCode.Trim();
        string uid = Uid;
        if (string.Equals((_req.ReadyDest ?? "").Trim(), "STORE-FG", StringComparison.OrdinalIgnoreCase))   // removed destination (นนท์ 2026-12-12): old saved client value
            return ScanResult.Warn("ปลายทาง STORE-FG ยกเลิกแล้ว\nกรุณาเลือกปลายทาง READY OUT ใหม่ (STORE-WIP / PRODUCTION)");
        string destCode = NormReadyDest(_req.ReadyDest);
        if (destCode == null) return ScanResult.Warn("กรุณาเลือกปลายทาง READY OUT (STORE-WIP / PRODUCTION)");

        var selfFlow = ScopeStocks.Where(s => s.IsSelfFlow).ToList();
        var stock = SelectedStock ?? (selfFlow.Count == 1 ? selfFlow[0] : null);
        if (stock == null || !stock.IsSelfFlow || stock.IsMain) return ScanResult.Warn("READY OUT ใช้ได้เฉพาะคลัง STORE-OUTS");

        StockModel dest = null;
        if (destCode != ReadyDestProduction)
        {
            dest = new StockService().GetStocks().FirstOrDefault(s => string.Equals(s.Code, destCode, StringComparison.OrdinalIgnoreCase));
            if (dest == null) return ScanResult.Warn($"ไม่พบคลังปลายทาง {destCode}");
        }

        var codes = ExtractReturnScanCodes(rawBarcodeFull, out BarcodeFormatModel matchedFmt);
        string code = codes[0];

        string channelError = CheckChannel(stock, false, false, matchedFmt);   // same label channel as RETURN
        if (channelError != null) return ScanResult.Err(channelError + $"\n\nCode: {rawBarcodeFull}");

        string whoError = CheckWho(stock, out ScanService.ScanWho who, out string focus);
        if (whoError != null)
        {
            var w = ScanResult.Warn(whoError + $"\n\nCode: {rawBarcodeFull}", focus == "layout" ? "SCAN LAYOUT FIRST" : "EMPLOYEE / DEPARTMENT");
            w.Focus = focus;
            return w;
        }

        var part = FindPartByCodes(matchedFmt, codes);
        if (part == null) return ScanResult.Err($"[รายการไม่สำเร็จ] ไม่พบข้อมูลสินค้าในระบบ\nCode: {code}{LookupNoteText}");

        decimal? pack = _scanService.PackSizeOf(part.PartId);
        string mode = NormQtyMode(_req.ReadyQty);
        string destText = destCode == ReadyDestProduction ? "ออกไปผลิต (ไม่เข้าคลัง)" : $"เข้าคลัง {destCode}";

        // ready now = RETURN - READYOUT (same sums as the Store page)
        // shortcut: check-then-write without a lock, two READY OUT scans of the same part at the same moment can both pass; add UPDLOCK if that happens
        decimal ready = FlowNow(stock, part.PartId).Ready;
        if (mode == "ALL" && ready <= 0)
            return ScanResult.Warn($"ไม่มียอดพร้อมใช้งาน\n{part.PartCode}\n\nCode: {rawBarcodeFull}");
        var (rows, ask, warn) = QtyRows(mode, pack, _req.EnteredQty, ready, stock.AllowDecimal);
        if (warn != null) return ScanResult.Warn(warn + $"\n\nCode: {rawBarcodeFull}");
        if (ask != null)
            return new ScanResult
            {
                Kind = "NeedQty", QtyDecimal = ask == "BOX" ? false : stock.AllowDecimal, PackSize = pack, QtyUnit = ask, Title = "READY OUT",
                Message = $"{part.PartName}\nProduct Code: {part.PartCode}\n\n" + (ask == "BOX" ? $"กรอกจำนวนกล่องที่นำออก (กล่องละ {Qty.Text(pack ?? 0, stock.AllowDecimal)})" : "เลือกจำนวนที่นำออก (พร้อมใช้งาน)") + $" -> {destText}",
                Candidates = new List<StockChoiceDto> { new() { StkId = stock.StkId, Code = stock.Code, Name = stock.Name } }
            };
        if (rows.Sum() > ready)
            return ScanResult.Warn($"ยอดพร้อมใช้งานไม่พอ (พร้อมใช้งาน {Qty.Text(ready, stock.AllowDecimal)})\n{part.PartCode}\n\nCode: {rawBarcodeFull}");

        if (!IsTestMode)
        {
            // 1 box = 1 READYOUT row (+ 1 IN row at the destination stock), all rows in ONE transaction
            bool suffix = matchedFmt == null || (string.IsNullOrWhiteSpace(matchedFmt.MatchStart) && IsOwnQr(rawBarcodeFull, stock));
            var outs = new List<ScanService.StockRow>();
            var db = new List<ScanService.StockRow>();
            foreach (decimal q in rows)
            {
                var o = new ScanService.StockRow(q, suffix ? WithQrSuffix(rawBarcodeFull, stock, part) : rawBarcodeFull, "READYOUT", stock);
                outs.Add(o); db.Add(o);
                if (dest != null) db.Add(new ScanService.StockRow(q, o.RefNo, "IN", dest));
            }
            if (!_scanService.UpdateStockRows(part.PartId, part.PartACode, uid, db, who: who))
                return ScanResult.Err("บันทึก READY OUT ไม่สำเร็จ (ไม่มีการบันทึกใดๆ) กรุณาลองใหม่อีกครั้ง");
            foreach (var o in outs)
                LogService.WriteScanLog(uid, "SCAN_READYOUT", part.PartCode, part.PartACode, o.Qty, ($"STOCK: {stock.Code} -> {destCode}" + (who?.LogText ?? "")).Trim());
        }

        return RowsResult(part, stock, IsTestMode ? "TEST" : "READYOUT", inputCode, who, rows, $"READY OUT {RowsText(mode, rows, stock.AllowDecimal)} -> {destCode}");
    }

    private ScanItemModel NewItem(ScanItemModel result, StockModel stock, string status, string raw)
    {
        var item = new ScanItemModel
        {
            PartId = result.PartId, PartCode = result.PartCode, PartName = result.PartName, PartNo = result.PartNo, PartACode = result.PartACode,
            Qty = result.Qty, StkId = stock.StkId, StockCode = stock.Code, ShowStockInCode = IsMultiScope, Status = status, UpdateTime = DateTime.Now,
            Layout = result.Layout
        };
        ApplyDisplay(item, raw, fetchInfo: true);
        return item;
    }

    // ---------------------------------------------------------------- DISPLAY
    private void EnsureDisplay()
    {
        if (_displayMap != null) return;
        _displayMap = _scanService.GetScanDisplayMap(Uid);
        _displayFormats = _displayMap.Values.Any(v => v.StartsWith("FIELD:")) ? new StockService().GetFormats() : new List<BarcodeFormatModel>();
    }

    private void ApplyDisplay(ScanItemModel item, string raw, bool fetchInfo)
    {
        EnsureDisplay();
        if (item == null || !_displayMap.TryGetValue(item.StkId, out string key)) { if (item != null) item.DisplayCode = null; return; }
        if (!string.IsNullOrEmpty(raw)) item.RefNo = raw;
        if (fetchInfo && (key == "PartA" || key == "PartB" || key == "PartNumber" || key == "Model") && item.PartA == null && item.PartId > 0)
        {
            var info = _scanService.GetPartDisplayInfo(item.PartId);
            item.PartA = info.PartA; item.PartNumber = info.PartNumber; item.Model = info.Model; item.PartB = info.PartB;
        }
        string v = ScanDisplay.Resolve(key, item.PartCode, item.PartA, item.PartNumber, item.Model, item.PartName, item.RefNo, _displayFormats, item.PartB);
        item.DisplayCode = string.IsNullOrWhiteSpace(v) ? null : v;
    }

    // ---------------------------------------------------------------- เงื่อนไขเดิม (ScanInViewModel)
    private string CheckWho(StockModel stock, out ScanService.ScanWho who, out string focus)
    {
        who = null; focus = null;
        if (stock == null || IsTestMode) return null;
        bool emp = _scope.AskEmployee.Contains(stock.StkId), dept = _scope.AskDepartment.Contains(stock.StkId);
        // 📍 LAYOUT: สแกนรับเข้า / คืน ต้องสแกน QR ตำแหน่งจัดเก็บก่อน · สแกนออก = บันทึกตำแหน่งให้ถ้าสแกนไว้ (ไม่บังคับ)
        bool lay = DbSchema.HasLayout && _scope.AskLayout.Contains(stock.StkId);
        string layout = lay ? (_req.Layout ?? "").Trim() : null;
        if (lay && layout.Length == 0 && !IsScanOutMode)
        {
            focus = "layout";
            return $"กรุณาสแกน QR LAYOUT (ตำแหน่งจัดเก็บ) ก่อน แล้วค่อยสแกนป้ายลูกค้า\nคลัง {stock.Code} ต้องบันทึกตำแหน่งที่จัดเก็บ";
        }
        if (layout?.Length > 120) layout = layout[..120];
        // 📦 PLATE S1–S9 full (3 packs) -> scan another location (normal scan-in only · return / remainder may go over: Layout shows "เก็บเกิน")
        if (lay && layout.Length > 0 && !IsScanOutMode && !IsReturnMode && !IsRemainderMode)
        {
            var load = new LayoutService().PlateLoad(layout);
            if (load is { } pl && pl.Count >= LayoutService.PlateCap)
            {
                focus = "layout";
                return $"ตำแหน่ง {pl.Loc} เต็มแล้ว ({pl.Count}/{LayoutService.PlateCap} แพ็ค)\nกรุณาสแกน QR ตำแหน่งอื่น เช่น S ช่องถัดไป";
            }
        }
        if (!emp && !dept)
        {
            if (!string.IsNullOrEmpty(layout)) who = new ScanService.ScanWho { Layout = layout };
            return null;
        }
        if (emp && string.IsNullOrWhiteSpace(_req.EmployeeId))
        {
            focus = "employee";
            return $"กรุณากรอก EMPLOYEE ID (รหัสพนักงาน) ก่อนสแกน\nคลัง {stock.Code} ต้องบันทึกรหัสพนักงานของคนที่สแกน";
        }
        if (dept)
        {
            var departments = new ScannerSetupService().GetDepartments();
            if (string.IsNullOrWhiteSpace(_req.Department) || !departments.Contains(_req.Department))
            {
                focus = "department";
                return departments.Count == 0
                    ? ScannerSetupService.WithContacts($"คลัง {stock.Code} ต้องเลือก DEPARTMENT แต่ยังไม่มีรายการแผนก\nกรุณาติดต่อ Admin (User Management > SETUP > DEPARTMENTS)")
                    : $"กรุณาเลือก DEPARTMENT (แผนก) ก่อนสแกน\nคลัง {stock.Code} ต้องบันทึกแผนกของคนที่สแกน";
            }
        }
        who = new ScanService.ScanWho { EmployeeId = emp ? _req.EmployeeId.Trim() : null, Department = dept ? _req.Department : null, Layout = string.IsNullOrEmpty(layout) ? null : layout };
        return null;
    }

    private StockModel ResolveStock(bool isOut, bool isPickList, BarcodeFormatModel supplierFmt, List<string> codes, string rawBarcode, out ScanResult stop, bool allowShare = true)
    {
        stop = null;
        var part = FindPartByCodes(supplierFmt, codes);
        if (part == null)
        {
            stop = ScanResult.Err($"[รายการไม่สำเร็จ] ไม่พบข้อมูลสินค้าในระบบ หรือบาร์โค้ดยังไม่ได้ลงทะเบียน\nCode: {codes.FirstOrDefault()}{LookupNoteText}");
            return null;
        }

        var memberIds = _scanService.GetPartStockIds(part.PartId);
        var scope = ScopeStocks;
        var candidates = scope.Where(s => memberIds.Contains(s.StkId)
                                       && (isOut ? s.CanScanOut : s.CanScanIn)
                                       && CheckChannel(s, isOut, isPickList, supplierFmt) == null).ToList();

        // 🔗 script 88 (STORE-COAT / STORE-ZINC): scan IN may also go to a scope stock whose SharePartsFrom lists a stock the part is in
        //    (no registration needed: sp_Stock_AddQty adds the part's row in that stock on the first IN) · OUT / RETURN stay member-only
        //    only when no member stock in the scope takes it, so a normal WIP / FG scan still saves straight away (no stock chooser)
        if (!isOut && allowShare && candidates.Count == 0)
        {
            var memberCodes = _scope.AllStocks.Where(s => memberIds.Contains(s.StkId)).Select(s => s.Code).ToHashSet(StringComparer.OrdinalIgnoreCase);
            candidates.AddRange(scope.Where(s => !memberIds.Contains(s.StkId) && s.CanScanIn && s.ShareCodes.Any(memberCodes.Contains)
                                              && CheckChannel(s, false, isPickList, supplierFmt) == null));
        }

        int? deductSrc = DeductSourceFor(supplierFmt);
        if (!isOut && deductSrc != null && candidates.Count > 1)
            candidates.RemoveAll(s => s.StkId == deductSrc.Value);

        if (candidates.Count == 0)
        {
            var inStocks = scope.Where(s => memberIds.Contains(s.StkId)).Select(s => s.Code).ToList();
            string where = inStocks.Count == 0
                ? "สินค้านี้ไม่ได้อยู่ในคลังที่เลือกไว้"
                : $"สินค้านี้อยู่ในคลัง {string.Join(", ", inStocks)} แต่คลังนั้นไม่ได้เปิดให้{(isOut ? "จ่ายออก" : "รับเข้า")}ด้วยป้าย/QR แบบนี้";
            stop = ScanResult.Err($"[ระงับการทำรายการ] ไม่พบคลังที่{(isOut ? "จ่ายออก" : "รับเข้า")}รายการนี้ได้\n\n{where}\n\n{part.PartCode} - {part.PartName}\nCode: {rawBarcode}");
            return null;
        }

        if (candidates.Count == 1) return candidates[0];

        if (isOut && _scope.PriorityId.HasValue)
        {
            var first = candidates.FirstOrDefault(s => s.StkId == _scope.PriorityId.Value);
            if (first != null) return first;
        }

        // ผู้ใช้เลือกคลังมาแล้ว (ต้องอยู่ในรายการที่เลือกได้เท่านั้น)
        if (_req.ChosenStockId.HasValue)
        {
            var chosen = candidates.FirstOrDefault(s => s.StkId == _req.ChosenStockId.Value);
            if (chosen != null) return chosen;
        }

        stop = new ScanResult
        {
            Kind = "NeedStock",
            Title = isOut ? "SELECT STOCK ( OUT )" : "SELECT STOCK ( IN )",
            Message = $"{part.PartCode}  •  {part.PartName}\nสินค้านี้อยู่หลายคลัง กรุณาเลือกคลังที่จะ{(isOut ? "จ่ายออก" : "รับเข้า")}",
            Candidates = candidates.Select(s => new StockChoiceDto { StkId = s.StkId, Code = s.Code, Name = s.Name }).ToList()
        };
        return null;
    }

    private List<string> ExtractReturnScanCodes(string raw, out BarcodeFormatModel matchedFmt)
    {
        matchedFmt = null;
        if (string.IsNullOrWhiteSpace(raw)) return new List<string> { string.Empty };
        matchedFmt = MatchSupplier(raw, SelectedStock, out List<string> codes, out _);
        if (matchedFmt != null) return codes;
        string trimmed = raw.Trim();
        if (trimmed.IndexOf(QrFormat.Sep) >= 0) return new List<string> { SysQrCode(trimmed, SelectedStock) };
        // ▣ QR ระบบที่ตั้งตัวคั่นเอง: ใช้เมื่อเจอ PRODUCT CODE จริงเท่านั้น ไม่เจอ = แบบเดิม
        string own = SysQrCode(trimmed, SelectedStock, out bool isOwnQr);
        return new List<string> { isOwnQr ? own : trimmed };
    }

    // ▣ QR ระบบ: รูปแบบที่ 2 ต่อคลัง (Nexus.ProductControlSettings.QrFields) - เก็บไว้ 30 วินาทีเหมือนเดิม
    private static Dictionary<int, ProductControlLayout> _qrLayouts;
    private static DateTime _qrLayoutsAt;
    private static readonly object _qrLock = new();
    private static Dictionary<int, ProductControlLayout> QrLayouts()
    {
        lock (_qrLock)
        {
            if (_qrLayouts == null || (DateTime.Now - _qrLayoutsAt).TotalSeconds > 30)
            {
                try { _qrLayouts = new ProductControlLayoutService().GetAll(); }
                catch { _qrLayouts ??= new Dictionary<int, ProductControlLayout>(); }
                _qrLayoutsAt = DateTime.Now;
            }
            return _qrLayouts;
        }
    }

    private string SysQrCode(string raw, StockModel stock) => SysQrCode(raw, stock, out _);

    // found = อ่านได้จาก QR ระบบที่ตั้งตัวคั่นเอง (เจอ PRODUCT CODE จริง) - QR แบบ | / รหัสทั่วไป = false (ทำงานแบบเดิมทุกอย่าง)
    private string SysQrCode(string raw, StockModel stock, out bool found)
    {
        found = false;
        string t = (raw ?? "").Trim();
        string Legacy(string s)
        {
            var parts = s.Split(new[] { '|', ' ', '\t' }, StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length == 0) return s;
            string first = parts[0].Trim();
            return first.Length > 2 && char.IsDigit(first[0]) && char.IsLetter(first[1]) ? first.Substring(1) : first;
        }
        if (t.IndexOf(QrFormat.Sep) < 0)
        {
            // ▣ QR ระบบที่ตั้งตัวคั่นเอง (ADMIN > QR CODE) - ไม่เจอ PRODUCT CODE = แบบเดิม
            string own = OwnSepQrCode(t, stock);
            if (own != null) { found = true; return own; }
            return Legacy(t);
        }

        var fields = t.Split(QrFormat.Sep).Select(x => x.Trim()).ToArray();
        var lay = QrLayouts();
        var ids = stock != null ? new List<int> { stock.StkId } : ScopeStocks.Select(s => s.StkId).ToList();
        ids.Add(0);
        var idx = new List<int>();
        foreach (int id in ids)
            if (lay.TryGetValue(id, out var l)) { int i = QrFormat.CodeIndex(l.QrFields); if (!idx.Contains(i)) idx.Add(i); }
        if (!idx.Contains(0)) idx.Add(0);
        idx = idx.Where(i => i < fields.Length && fields[i].Length > 0).ToList();
        if (idx.Count == 0) return Legacy(t);
        if (idx.Count == 1) return idx[0] == 0 ? Legacy(t) : fields[idx[0]];

        try
        {
            var found2 = new ProductControlLayoutService().ExistingCodes(idx.Select(i => fields[i]));
            foreach (int i in idx) if (found2.Contains(fields[i])) return fields[i];
        }
        catch { }
        return idx[0] == 0 ? Legacy(t) : fields[idx[0]];
    }

    // ▣ QR ระบบที่ตั้งตัวคั่นเอง (เว้นวรรค / ; / , / Tab ...) ของคลังที่สแกนอยู่ -> PRODUCT CODE ที่มีในระบบจริง / ไม่ใช่ = null
    //   ลองช่อง PRODUCT CODE ตามรูปแบบก่อน แล้วช่องอื่น (ชื่อสินค้ามีเว้นวรรค = ตำแหน่งช่องเลื่อนได้) - ใช้รหัสตามจริง ไม่ตัดเลขหัว
    private string OwnSepQrCode(string t, StockModel stock)
    {
        var own = QrLayoutsFor(stock).Where(l => l.QrSep != QrFormat.DefaultSep && !string.IsNullOrEmpty(l.QrSep) && t.Contains(l.QrSep)).ToList();
        foreach (string sep in own.Select(l => l.QrSep).Distinct())
        {
            var fields = t.Split(new[] { sep }, StringSplitOptions.None).Select(x => x.Trim()).ToArray();
            // ช่องรหัสตามรูปแบบก่อน (PRODUCT CODE / PART NO / PART A / PART B / QR CODE / MODEL) แล้วค่อยช่องอื่น
            var order = new List<int>();
            foreach (var l in own.Where(l => l.QrSep == sep))
                foreach (string key in new[] { "CODE", "PARTNO", "PARTA", "PARTB", "QRCODE", "MODEL" })
                {
                    int pos = l.QrFields.IndexOf(key);
                    if (pos >= 0) order.Add(pos);
                }
            for (int i = 0; i < fields.Length; i++) order.Add(i);
            var candidates = order.Distinct().Where(i => i < fields.Length && fields[i].Length > 0).Select(i => fields[i]).Distinct().ToList();
            if (candidates.Count == 0) continue;
            try
            {
                var exist = new ProductControlLayoutService().ExistingCodes(candidates);
                string hit = candidates.FirstOrDefault(c => exist.Contains(c));
                if (hit != null) return hit;
                // ไม่ใช่ PRODUCT CODE -> หาแบบเดียวกับหน้าแสกน (QR / PART A / PART NO) ตามจริง ไม่ตัดเลขหัว
                hit = candidates.FirstOrDefault(c => _scanService.GetPartByScan(c) != null);
                if (hit != null) return hit;
            }
            catch { }
        }
        return null;
    }

    // 📷 QR + DATE + REF + RUNNING คั่นด้วยตัวคั่นของ QR คลังนั้น เช่น 5T072-4943-1  20 -> 5T072-4943-1  20 2610 KUBOTA 0001
    //    ป้ายที่ต่อท้ายไปแล้ว (ช่องเกินรูปแบบ QR ของคลัง) = ไม่ต่อซ้ำ · อ่านค่าไม่ได้ = บันทึก QR เดิม (ไม่ขวางการสแกน)
    private string WithQrSuffix(string raw, StockModel stock, ScanItemModel part)
    {
        if (!DbSchema.HasScanQrSuffix || stock == null || !_scope.QrSuffixes.TryGetValue(stock.StkId, out var q)) return raw;
        try
        {
            var lay = QrLayouts();
            var l = lay.TryGetValue(stock.StkId, out var x) ? x : lay.TryGetValue(0, out var all) ? all : null;
            string sep = QrFormat.CleanSep(l?.QrSep);
            if (l != null && raw.Split(new[] { sep }, StringSplitOptions.None).Length > l.QrFields.Count) return raw;

            var now = DateTime.Now;
            var parts = new List<string> { q.DateText(now), QrSuffix.RefValue(part.PartId, q.RefField), q.NextRunning(stock.StkId, now) }
                .Where(v => !string.IsNullOrEmpty(v)).Select(v => sep.Trim().Length > 0 ? v.Replace(sep, "/") : v).ToList();
            return parts.Count == 0 ? raw : raw + sep + string.Join(sep, parts);
        }
        catch (Exception ex)
        {
            try { LogService.WriteLog(Uid, "QR_SUFFIX_ERROR", $"{stock.Code} | {raw} | {ex.Message}", part.PartCode); } catch { }
            return raw;
        }
    }

    // QR ระบบของคลังนี้ที่ตั้งตัวคั่นเอง (ไม่ใช่ |) - จำนวนช่องไม่เกินรูปแบบ QR ของคลัง
    private bool IsOwnQr(string raw, StockModel stock)
    {
        if (stock == null) return false;
        var lay = QrLayouts();
        var l = lay.TryGetValue(stock.StkId, out var x) ? x : lay.TryGetValue(0, out var all) ? all : null;
        if (l == null || string.IsNullOrEmpty(l.QrSep) || l.QrSep == QrFormat.DefaultSep || !raw.Contains(l.QrSep)) return false;
        int n = raw.Split(new[] { l.QrSep }, StringSplitOptions.None).Length;
        return n >= 2 && n <= l.QrFields.Count;
    }

    // ▣ รูปแบบ QR ของคลังที่สแกนอยู่ (+ ALL STOCKS)
    private List<ProductControlLayout> QrLayoutsFor(StockModel stock)
    {
        var lay = QrLayouts();
        var ids = stock != null ? new List<int> { stock.StkId } : ScopeStocks.Select(s => s.StkId).ToList();
        ids.Add(0);
        return ids.Distinct().Select(id => lay.TryGetValue(id, out var l) ? l : null).Where(l => l != null).ToList();
    }

    public static string CheckChannel(StockModel stock, bool isOut, bool isPickList, BarcodeFormatModel supplierFmt,
                                      Func<StockModel, BarcodeFormatModel, bool> acceptsLabel)
    {
        string dir = isOut ? "จ่ายออก" : "รับเข้า";
        if (stock.IsLiveView && !stock.WritesStorePc)
            return $"คลัง {stock.Code} ไม่เปิดให้สแกน{dir}ใน CHR-Nexus ชั่วคราว\n{StockModel.LiveViewMessage}";
        if (isPickList)
            return (isOut ? stock.OutPickList : stock.InPickList) ? null : $"คลัง {stock.Code} ไม่ได้เปิดให้{dir}ด้วย Pick List QR";
        if (supplierFmt != null)
        {
            if (!(isOut ? stock.OutSupplier : stock.InSupplier))
                return $"คลัง {stock.Code} ไม่ได้เปิดให้{dir}ด้วยป้าย Supplier ({supplierFmt.Name})";
            if (!acceptsLabel(stock, supplierFmt))
                return $"คลัง {stock.Code} ไม่รองรับป้าย Supplier รูปแบบ {supplierFmt.Name}";
            return null;
        }
        return (isOut ? stock.OutSysQr : stock.InSysQr) ? null : $"คลัง {stock.Code} ไม่ได้เปิดให้{dir}ด้วย QR ระบบ";
    }

    private string CheckChannel(StockModel stock, bool isOut, bool isPickList, BarcodeFormatModel supplierFmt) =>
        CheckChannel(stock, isOut, isPickList, supplierFmt, StockAcceptsLabel);

    private ScanItemModel FindPartByCodes(BarcodeFormatModel fmt, List<string> codes)
    {
        var prefer = PreferStocks(SelectedStock);
        var part = _scanService.FindPart(fmt, codes, out string note, prefer);
        // deduct-label (Panta-2 / Picklist-Panta): a name hit that is not a part of the receiving stock is never received under it
        //   -> IN = NOT DEDUCTED (NO_PRODUCT hold, approver picks the code) · OUT = error
        if (part != null && WrongStockPart(fmt?.SourceStkId, _scanService.GetPartStockIds(part.PartId), prefer))
        {
            note = $"ป้ายตัดคลังต้นทาง: สินค้าที่หาเจอ ({part.PartCode}) ไม่อยู่ในคลังที่รับ · ไม่รับเข้าด้วยรหัสนี้";
            part = null;
        }
        _lookupNote = note;
        return part;
    }

    // only a part of the SOURCE stock (e.g. STORE-PANTA master-width part) that the receiving stock does not hold is refused;
    // parts in no stock list (old STORE-MAT parts with IsShowInMaster = 0) keep being received as before (replay of real scans: 0 changes)
    public static bool WrongStockPart(int? sourceStkId, ISet<int> partStocks, ICollection<int> receiving) =>
        sourceStkId.HasValue && partStocks.Contains(sourceStkId.Value) && receiving != null && receiving.Count > 0 && !receiving.Any(partStocks.Contains);

    private List<int> PreferStocks(StockModel stock)
    {
        if (stock != null) return new List<int> { stock.StkId };
        var sources = new HashSet<int>(_allFormats.Where(f => f.SourceStkId.HasValue).Select(f => f.SourceStkId.Value));
        return ScopeStocks.Where(s => !sources.Contains(s.StkId)).Select(s => s.StkId).ToList();
    }

    private BarcodeFormatModel MatchSupplier(string raw, StockModel stock, out List<string> codes, out decimal? qty, bool receiving = false)
    {
        codes = null; qty = null;
        var linked = stock != null ? new HashSet<int>(stock.FormatIds) : new HashSet<int>(ScopeStocks.SelectMany(s => s.FormatIds));
        var ordered = _allFormats.OrderBy(f => linked.Contains(f.FmtId) ? 0 : 1).ToList();
        var hits = new List<(BarcodeFormatModel Fmt, List<string> Codes, decimal? Qty)>();
        foreach (var fmt in ordered)
            if (fmt.TryParse(raw, out List<string> c, out decimal? q)) hits.Add((fmt, c, q));
        _supplierHits = hits;
        if (hits.Count == 0) return null;

        var pick = hits[0];
        if (hits.Count > 1)
        {
            var prefer = PreferStocks(stock);
            // a label that fits several formats belongs to the one reading more fields (FG 8 fields beats SUB 7) - stable, ties keep linked-first order
            var found = hits.Select(h => (Hit: h, Part: _scanService.FindPart(h.Fmt, h.Codes, out _, prefer))).Where(x => x.Part != null)
                .OrderByDescending(x => x.Hit.Fmt.MinFields).ToList();
            if (found.Count > 0)
            {
                pick = found[0].Hit;
                if (receiving && found.Count > 1)
                {
                    var sources = new HashSet<int>(hits.Where(h => h.Fmt.SourceStkId.HasValue).Select(h => h.Fmt.SourceStkId.Value));
                    var scope = stock != null ? new List<StockModel> { stock } : ScopeStocks;
                    var receiveIds = new HashSet<int>(scope.Where(s => !sources.Contains(s.StkId)).Select(s => s.StkId));
                    foreach (var x in found)
                        if (_scanService.GetPartStockIds(x.Part.PartId).Overlaps(receiveIds)) { pick = x.Hit; break; }
                }
            }
        }
        codes = pick.Codes; qty = pick.Qty;
        return pick.Fmt;
    }

    private void FormatForStock(StockModel stock, ref BarcodeFormatModel fmt, ref List<string> codes, ref decimal? qty)
    {
        if (stock == null || fmt == null || stock.FormatIds.Contains(fmt.FmtId)) return;
        int minF = fmt.MinFields;
        var mine = _supplierHits.Where(h => stock.FormatIds.Contains(h.Fmt.FmtId) && h.Fmt.MinFields >= minF).ToList();   // never swap to a looser format (SUB 7 fields reading an FG label)
        if (mine.Count == 0) return;
        var prefer = new List<int> { stock.StkId };
        var withPart = mine.Select(h => (Hit: h, Part: _scanService.FindPart(h.Fmt, h.Codes, out _, prefer))).Where(x => x.Part != null).ToList();
        var inStock = withPart.FirstOrDefault(x => _scanService.GetPartStockIds(x.Part.PartId).Contains(stock.StkId));
        var pick = inStock.Hit.Fmt != null ? inStock.Hit : withPart.Count > 0 ? withPart[0].Hit : mine[0];
        fmt = pick.Fmt; codes = pick.Codes; qty = pick.Qty;
    }

    private int? DeductSourceFor(BarcodeFormatModel fmt) =>
        fmt?.SourceStkId ?? _supplierHits.Select(h => h.Fmt.SourceStkId).FirstOrDefault(s => s.HasValue);

    private BarcodeFormatModel CoilFormatFor(BarcodeFormatModel fmt) =>
        fmt != null && (fmt.HasCoilNo || fmt.MotherCoilPos > 0) ? fmt
        : _supplierHits.Select(h => h.Fmt).FirstOrDefault(f => f.HasCoilNo || f.MotherCoilPos > 0);

    private bool StockAcceptsLabel(StockModel stock, BarcodeFormatModel fmt) =>
        stock.FormatIds.Contains(fmt.FmtId) || _supplierHits.Any(h => stock.FormatIds.Contains(h.Fmt.FmtId));
}
