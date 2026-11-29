# PLAN — CIMS › STOCK INTELLIGENCE (new sidebar menu)

Goal: an interactive analytics dashboard for executives and store staff, built **read-only** on top of the data CIMS already has. Nothing in Stock / Max-Min / Forecast / Min Report logic changes. No DB writes, no new tables, no mock data.

## 1. Data audit (real data, 2026-11-29)

| Source | What it has | Coverage |
|---|---|---|
| `Nexus.vw_StockMonitoring` (existing view, already used by Dashboard) | Part, stock, qty, Min, Max, `StockStatus` (NORMAL_GOOD / UNDER_MIN / OVER_MAX / NO_CONFIG), Customer, Category, Supplier | 3,121 rows / 7 stocks |
| `Nexus.PartStocks` | Qty + Min/Max per part per stock | SP 1,663 with Min · CONS 435 · FG 175 · PANTA 72 · CPN 10 · SUB / MAT / COAT / ZINC have **no Min/Max** |
| `Nexus.ScanTransactions` (+ `StockTransfers`, `ScanAdjustments`) | IN / OUT per part, date, qty | **since 9 Oct 2026 only (~7 weeks)** · MAT 945 · FG 4,900 (from 18 Nov, almost all IN) · SP 35 OUT, 0 IN · CONS 27 · PANTA 70 |
| `Nexus.MinWatch` / `MinWatchDays` / `MinReports` | Min incidents, BelowSince, ResolvedAt, daily qty, Remark/Reason | 555 incidents · daily history from 14 Nov · 36 reports with reasons |
| `Nexus.ForecastSummary` | Forecast / Order / Delivery per **customer per month** (not per part) | 1,044 rows |

## 2. KPI → data → what is possible now

| KPI | Calculation | Status |
|---|---|---|
| **A. Health** Healthy / Low / Critical / Overstock, distribution, warehouse comparison | `StockStatus` from the view. Critical = qty 0 or below 50% of Min; Low = below Min; Overstock = above Max; No config shown separately | ✅ full |
| **B. Min performance** total incidents, ≥ 3 days, repeated items, recovered, avg recovery time, monthly trend | `MinWatch` (BelowSince → ResolvedAt), repeated = same part > 1 incident | ✅ full (history starts when Min Watch started) |
| Root cause from Remark | Group `MinReports.Reason` by the reason list (`MinReportReasons`) + free-text words | ✅ only 36 reports so far |
| **C. Movement** Stock In / Out, monthly consumption | `ScanTransactions` by month | ⚠️ only ~2 months; SP has no IN scans |
| Fast / Slow / Non moving | OUT qty in the selected range, ranked; Non moving = no movement in range | ⚠️ meaningful for MAT / CONS / PANTA; **range limited to 9 Oct onwards** |
| Stock aging | No lot / receipt-date data → show **days since last movement** instead (labeled as such) | ⚠️ substitute, not true FIFO aging |
| **D. Optimization** Overstock items, excess qty (qty − Max) | from the view | ✅ |
| Coverage days | qty ÷ average daily OUT | ⚠️ only for parts with OUT scans; others "-" (no consumption data) |
| Reorder recommendation | qty ≤ Min → suggest (Max − qty), rounded up to box qty — **display only**, existing Max-Min / PR untouched | ✅ |
| Suggested improvement | rules: Min never hit + overstock → lower Max; repeated Min → raise Min; no config → set Max/Min | ✅ rule-based text |

**Missing data (needs action from the shop floor, not code):** SP IN scans, Min/Max for SUB / MAT / CPN, longer scan history. The dashboard will show a "DATA COVERAGE" note per stock instead of a fake number.

## 3. Screens (CIMS sidebar → STOCK INTELLIGENCE)

One page, 4 tabs: **HEALTH · MIN PERFORMANCE · MOVEMENT · OPTIMIZATION**
- Filter row (one line): date range, warehouse (multi), customer, Part code/name search
- KPI tiles → click opens the drill-down part list
- Charts (house chart style, dataviz rules) → click a bar / slice = filter the table
- Table: sort, column filter, paging, phone = cards; row click → part detail drawer (image, qty, Min/Max, last movements, Min history)
- EXPORT EXCEL (ClosedXML, existing ExportService pattern) and PDF (existing jsPDF)
- Realtime: `useLive` on stock topics, update changed rows only
- Responsive desktop / tablet / phone, Thai messages, UPPERCASE labels

## 4. Build

- Backend `Controllers/Cims/StockIntelController.cs` + `Services/Cims/StockIntelService.cs`: 4 read-only endpoints (+ export), Dapper, `WITH (NOLOCK)`, filters as parameters, results cached 30 s.
- Frontend `app/(app)/cims/stock-intel/` copying the CIMS Dashboard page layout.
- Permission: new SystemID `STOCK_INTEL` (UserSession + MeDto + UserAdminService + PermissionModal CIMS group) — access = existing DASHBOARD right **OR** STOCK_INTEL, so nobody loses access.
- No DB scripts.

Slices (each shippable): 1 API + HEALTH tab · 2 MIN PERFORMANCE · 3 MOVEMENT · 4 OPTIMIZATION + export · 5 review + release.

## 5. Team
- Main (Opus): plan, API contracts, review of calculations.
- backend (sonnet): service + controller. frontend (sonnet): page, charts, drill-down. Different folders → parallel.
- reviewer (sonnet): calculation + permission check before release.

## 6. API contract (approved by นนท์ 2026-11-29 — both agents build to this)

Permission: new SystemID `STOCK_INTEL` (VIEW). Access = `CanViewDashboard || CanViewStockIntel`. Rows only for stocks `Me.CanViewStock(stock)`.

`GET /api/stock-intel/data?from=yyyy-MM-dd&to=yyyy-MM-dd&stocks=1,2&customer=X&q=text`
(defaults: from = first day of month 2 months ago, to = today; stocks empty = all visible). Cached 30 s per filter key (LiveCache).
```jsonc
{
  "time": "HH:mm:ss",
  "range": { "from": "2026-10-01", "to": "2026-11-29", "days": 60 },
  "stocks": [ { "stkId": 3, "code": "STORE-FG", "name": "...", "hasMinMax": true, "parts": 1571,
                "scanSince": "2026-11-18" | null, "inScans": 4899, "outScans": 1,
                "coverage": "OK" | "NO_MINMAX" | "NO_OUT_SCANS" | "NO_SCANS" } ],   // DATA COVERAGE note per stock
  "customers": ["ZF", "..."],
  "dataSince": "2026-10-09",                 // first scan in the system
  "rows": [ PartRow ],                       // one per part per stock (visible stocks, after filters)
  "min": {                                   // Min incidents (Nexus.MinWatch) whose BelowSince is in range
    "total": 0, "ge3Days": 0, "repeatedParts": 0, "recovered": 0, "open": 0, "avgRecoveryHours": 0 | null,   // null when nothing recovered
   
    "monthly": [ { "month": "2026-11", "incidents": 0, "recovered": 0 } ],
    "reasons": [ { "reason": "รอ Order", "count": 0 } ]           // MinReports.Reason grouped by the base reason text
  },
  "movement": { "monthly": [ { "month": "2026-11", "inQty": 0, "outQty": 0 } ] }
}
```
PartRow:
```jsonc
{ "key": "3-7189", "stkId": 3, "stockCode": "STORE-FG", "partId": 7189, "partCode": "-", "partA": "A929-00006", "partNo": "32192286",
  "partName": "...", "customer": "ZF", "imageUrl": "/api/images/file?name=..." | null,
  "qty": 600, "min": 52, "max": 120, "box": 30,
  "status": "HEALTHY" | "LOW" | "CRITICAL" | "OVER" | "NO_CONFIG",   // view StockStatus; CRITICAL = UNDER_MIN with qty <= 50% of Min (or 0)
  "inQty": 0, "outQty": 0, "lastMoveAt": "2026-11-20T10:00:00" | null, "daysIdle": 9 | null,
  "avgDailyOut": 0, "coverageDays": 12.5 | null,
  "move": "FAST" | "SLOW" | "NON" | "NO_DATA",   // FAST = parts making the top 80% of OUT qty in their stock; SLOW = other parts with OUT; NON = no OUT in range but stock has OUT scans; NO_DATA = stock has no OUT scans in range
  "minIncidents": 0, "minOpenDays": 3.2 | null, "lastReason": "..." | null,
  "excessQty": 480,        // qty - max when OVER else 0
  "reorderQty": 0,         // qty < min: max - qty; PCS stocks rounded up to box, BOX/COIL stocks already in boxes (no rounding)
  "suggestion": "ลด MAX ..." | null,   // rule text, Thai
  "minMaxDays": 4.5 | null,   // longest Min incident in range, days (open ones measured to now)
  "minRecovered": 0,         // recovered incidents in range
  "lastReasonBase": "รอ Order" | null }   // BaseReason of lastReason (the reason bars group by this)
```
`GET /api/stock-intel/part/{stkId}/{partId}` → `{ row: PartRow, moves: [{ at, type, qty, balance, by }] (last 50), minHistory: [{ belowSince, resolvedAt, days, reason }] }`
`GET /api/stock-intel/export?tab=health|min|movement|optimization&bucket=<status|move|...>&<same filters>&reason=<base reason>` → .xlsx of the rows shown (ClosedXML). Frontend also sends `q`, and `stocks` = the single warehouse chip when set, so the file = the table. Buckets: health = status; min = GE3 (minMaxDays>=3) / REPEATED (minIncidents>=2) / RECOVERED (minRecovered>0) / OPEN (minOpenDays!=null) / empty = minIncidents>0; movement = IN / OUT / move; optimization = OVER / REORDER / NO_CONFIG / SUGGEST / EXCESS / empty = all rows. `reason` filters lastReasonBase. `part/{stkId}/{partId}?from=&to=` uses the page range. Min tiles other than TOTAL INCIDENTS / AVG RECOVERY count parts, not incidents.

Suggestion rules (first match): NO_CONFIG + qty>0 → "ตั้งค่า MAX / MIN" · OVER and minIncidents = 0 and move in (SLOW, NON) → "ลด MAX (เกิน {excess})" · minIncidents >= 2 → "เพิ่ม MIN (ต่ำกว่า MIN ซ้ำ {n} ครั้ง)" · LOW/CRITICAL → "สั่งเติม {reorder}" · NON with qty>0 → "ไม่เคลื่อนไหว {daysIdle} วัน ตรวจสอบการใช้งาน".
