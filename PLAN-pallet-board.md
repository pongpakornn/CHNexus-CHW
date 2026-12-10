# PALLET CONTROL board (นนท์ 2026-12-11)

Goal: /cims/pallet becomes ONE page: monthly usage charts on top, one pallet table grouped by customer below
(STATUS column = lamp + label like old SIGNAL, yearly FREQ IN/OUT/REPAIR from Pallet.PalletMoves), Store-style pager,
EXCEL menu with EXPORT DAY / MONTH / YEAR per customer (total row at bottom). The Multi-Scanner PALLET panel gets two
tables like the Store Multi-Scanner (DAILY PALLET SCAN + DAILY PALLET SUMMARY) with a CUSTOMER filter.

Rules: CHR-Nexus DB only (SELECT from Pallet.Pallets / Pallet.PalletMoves / Master.Customers / Nexus.Users), no schema change,
no write except SystemLogs via LogService. UPPERCASE labels, Thai messages, house components, responsive (phone = cards).

## API contract (backend builds, frontend consumes - do not change names)

GET /pallets/board?year=2026   guard = Guard(Me?.CanViewPallet == true); call _svc.AutoSync(5 min) like Summary
```
{ year: 2026, years: [2026, 2025],             // years that have moves, always incl. current year, newest first
  syncedAt, canSync,                            // same as /pallets/summary
  rows: [{ customer, customerName, palletCode, palletType, status, statusText, updatedAt,
           inFreq, outFreq, repairFreq, lastMoveAt }],   // every pallet; FREQ = count of PalletMoves in that year by Action (REGISTER ignored)
  months: [{ customer, month: 1..12, in, out, repair }] // only non-zero (customer, month) pairs of that year
}
```
rows sorted customer, palletType, PalletRules.NaturalCompare(palletCode). customer = ISNULL(NULLIF(CustomerShort,''),'-'),
customerName = Master.Customers name rule (CustomerNameThai -> CustomerName -> code) same as Summary().

GET /pallets/export?customer=&period=day|month|year&date=yyyy-MM-dd   guard = view; empty customer = all customers
-> xlsx (ClosedXML, house style like Services/Store/StoreExcel.cs), via ImportTemplateService.NewPath + Download(path); LogService "EXPORT_PALLET_EXCEL".
Period window: day = that date; month = 1st..end of that month; year = Jan 1..Dec 31.
Sheet "SUMMARY": title row (PALLET CONTROL · period text), per customer a group header, rows
NO | PALLET CODE | TYPE | STATUS | IN (FREQ.) | OUT (FREQ.) | REPAIR (FREQ.) | LAST MOVE, then a bold TOTAL row for that customer;
GRAND TOTAL at the very bottom when more than one customer. Sheet "MOVES": every move in the window
(DATE TIME | CUSTOMER | PALLET CODE | TYPE | ACTION | BEFORE | AFTER | BY). Headers + cells centred. No data -> Fail("ไม่มีข้อมูลในช่วงเวลาที่เลือก").

Scan panel needs NO new endpoint: /pallets/moves?date= already returns rows (customer, palletCode, palletType, action, statusBefore, statusAfter, by, movedAt).
