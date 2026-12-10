# PICKLIST PANTA (2026-12-08) — shared contract for backend + frontend

Goal (นนท์): the QR PICK LIST in IMPORT PENTA STOCK becomes **PICKLIST PANTA**: a table to pick rows, then cards
with PRODUCT CODE · PRODUCT NAME · MASTER COIL · NUMBER COIL · DATE (today) · COIL (count, 1) · WEIGHT (KG).
No RUNNING number. The card QR is scanned by Multi-Scanner like the Panta label (receive into STORE-MAT and deduct
STORE-PANTA). A whole master coil has no NUMBER COIL -> scanned as 1 Master Coil by weight.
QR layout (field order + separator) is set per stock in ADMIN (Inventory Registration) > PICKLIST PANTA, also reachable from SETUP CENTER.
The existing ERP Pick List page is renamed "Pick List ERP". Existing Barcode Formats (Panta-2 etc.) are NOT changed.

Rules: write only CHR-Nexus; ERP .10 / StorePC / EDP_SYSTEM SELECT only; never script Nexus.Permissions; do not touch
existing formats/rows; every write logged; labels UPPERCASE English, messages Thai; reuse house components.

## Field keys (fixed list)
CODE=PRODUCT CODE · NAME=PRODUCT NAME · MOTHER=MASTER COIL · COILNO=NUMBER COIL · DATE=DATE · COIL=COIL · WEIGHT=WEIGHT (KG)
Default order `CODE,NAME,MOTHER,COILNO,DATE,COIL,WEIGHT`, default separator `;`. CODE always present.
QR text = values in layout order joined by separator; separator chars / CR LF inside values are replaced by a space;
COILNO = "" for a whole master coil; DATE = dd/MM/yyyy (server date at request); COIL = "1"; WEIGHT = 0.### invariant.

## DB — database/nexus/147_Panta_Picklist.sql (+ _rollback), CHR-Nexus guard, re-runnable, additive only
- Nexus.ProductControlSettings: ADD PantaQrFields NVARCHAR(400) NULL, PantaQrSep NVARCHAR(5) NULL.
- INSERT Nexus.BarcodeFormats 'Picklist-Panta' (if missing) matching the DEFAULT layout: DELIMITER ';', DelimiterMode CHAR,
  MinFields 7, QuantityPosition 7, CoilNoPosition 4, MotherCoilPosition 3, SourceStockID = STORE-PANTA id, IsActive 1,
  CodeCut NONE, CreatedBy SYSTEM, SampleText = a real sample. Matching must find the same STORE-MAT part that Panta-2 finds
  (Panta-2 = MatchBy NAME, NameFields 6,7, AltCode 1): backend decides CodePosition/AltCodePosition/MatchBy/NameFields after
  reading ScanService.FindPart / GetPartByName — note STORE-PANTA parts and STORE-MAT coil parts are different PartIDs.
- INSERT Nexus.StockBarcodeFormats (STORE-MAT, new format) if missing. Rollback removes only these.

## API
- GET /products/admin adds `pantaFields: {key,label}[]`, `pantaStocks: number[]` (stocks with PentaPicking), `hasPantaQr: bool`,
  `pantaFormat: { name, delimiter, positions: Record<key, number> } | null` (from the new Barcode Format, for the admin hint);
  each layout gains `pantaFields: string[]`, `pantaSep: string`.
- POST /products/admin/layouts: LayoutSave gains `PantaFields`, `PantaSep` (null = unchanged). Log action PRODUCT_CONTROL_PANTA_QR.
- POST /store/{stkId}/penta/picking (same request) now returns
  `{ items: PantaCard[], skipped: string[] }`,
  `PantaCard = { key, ptId, code, name, master, coilNo, date, coil, weight, qr }` (coilNo "" = whole master coil).
- POST /store/{stkId}/penta/picking/log body `{ count, layout, coils: string[] }` -> LogService EXPORT_PANTA_PICKLIST.

## Scanner
BarcodeFormatModel.ReadCoil: NUMBER COIL blank and MASTER COIL present -> coilNo = master coil (existing rule then stores it
as a Master Coil, 1 coil). Unit test in CHR.Nexus.Api.Tests. No other scanner behaviour changes.

## Frontend
- AdminModal: tab "PANTA" = "PICKLIST PANTA" (stock cards = pantaStocks only, orderList of pantaFields with CODE locked,
  SEPARATOR like QR tab, PREVIEW with QrImage + text; hint lists positions the Barcode Format Picklist-Panta expects and warns
  (Thai) when the layout differs). Saved through saveLayouts. Optional prop `initialTab`.
- SETUP CENTER: card PICKLIST PANTA that opens the same AdminModal on the PANTA tab (Level 1, like the other admin cards).
- New PantaPickExport (cims/store): step 1 table to select rows (all ticked; desktop table / phone cards), step 2 LOGO + layout
  (reuse components/print/PickSheets: LAYOUTS, SheetPreview, Sheets, makePdf, QrImage) with the new card, PRINT / EXPORT PDF,
  then POST the log. StockTable uses it instead of PickingExport for PENTA; review button label "🏷 PICKLIST PANTA".
- Renames: lib/menu.ts Pick List -> label "Pick List ERP", title "PICK LIST (ERP)"; StockEditor checkbox
  -> "PICKLIST SYSTEMS • PICKLIST PANTA (ในหน้า IMPORT PENTA STOCK)".
- Already done by tech lead (do not redo): components/modals/Modal.tsx now portals to document.body.

## Backend notes
- Card NAME (and QR NAME) = Penta row MAT_SPEC + " " + DESCRIPTION (e.g. `SCGA270C-45 1.000 X 1320.00 X COIL`), fallback = part name.
  Why: STORE-PANTA and STORE-MAT parts share no PartCode / name (STORE-PANTA = master-width part, STORE-MAT = slit-width part);
  Panta-2 finds the STORE-MAT part by label fields 6,7 = MAT_SPEC + DESCRIPTION, so the card carries the same text.
- Format Picklist-Panta (FormatID 11): CodePosition 1, AltCodePosition NULL (the STORE-PANTA code must never be received into
  STORE-MAT by code), MatchBy NAME, NameFields "2". `pantaFormat.positions` = { CODE 1, NAME 2, MOTHER 3, COILNO 4, WEIGHT 7 } (DATE / COIL are not read by the scanner).
- Rows with no weight are skipped (`skipped`: "ไม่มีน้ำหนัก") - a 0 / blank qty card cannot be scanned. `coil` = "1" (string), `weight` = number.
