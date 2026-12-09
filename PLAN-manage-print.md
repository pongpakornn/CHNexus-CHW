# MANAGE STOCK: PRINT PICKLIST (coil) + PRINT PACKING (general) + HISTORY for all (นนท์ 2026-12-09)

## Decisions (นนท์)
- PRINT PICKLIST PANTA moves out of the Excel menu into MANAGE STOCK only (pentaPicking stocks). ERP "PRINT PICK LIST" of other stocks stays in Excel.
- STORE-MAT cards = same card / QR as PICKLIST PANTA (Picklist-Panta format).
- HISTORY for general stocks = HIDE/SHOW history + scan IN/OUT history of that stock.
- PRINT PACKING built now, card like the CHR box tag (no W/O running no.).
- Stock editor MANAGE STOCK split in 2 groups: COIL (MAT / PANTA = CountCoil) and GENERAL (all other stocks).

## Menu keys (Nexus.Stocks.ManageMenus, no schema change)
- COIL group (CountCoil): ADD, ADJUST, HIDE, HISTORY, PICKLIST
- GENERAL group (!CountCoil): PACKING, HIDE, HISTORY
- ManageMenuKeys = ADD, ADJUST, HIDE, HISTORY, PICKLIST, PACKING · CoilOnly = ADD, ADJUST, PICKLIST · GeneralOnly = PACKING
- NULL ManageMenus keeps today's default (coil stock: ADD, ADJUST, HIDE, HISTORY · other: none) -> no existing stock changes by itself.

## API contract (backend; permission = same as MANAGE STOCK of the stock: EDIT + APPROVE, menu enabled; log every print)
1. POST /store/{stkId}/manage/picklist  body { coilIds: int[], masters: string[] }
   -> { items: PantaCard[], skipped: string[] } (same PantaCard as /penta/picking/stock)
   - coilIds = chosen NUMBER COIL rows (card = master + number coil, coil weight)
   - masters = chosen MASTER COIL values (card = whole master: NUMBER COIL "-", weight = master weight / sum, 1 coil)
   - NAME/QR rules as today (LabelName from IMPORT PENTA; MAT coils without LabelName: a NAME that the scanner resolves to the same STORE-MAT part - prove with a test)
2. POST /store/{stkId}/manage/packing   body { partIds: int[] }
   -> { items: PackCard[] }
   PackCard = { partId, partA, partB, model, customer, partNo, name, packSize, qr }  (qr = the part's SYSTEM QR text, same generator as QR System printing; model "" when none)
3. GET  /store/{stkId}/manage/history?from&to  (general stocks)
   -> rows { at, kind: "HIDE"|"SHOW"|"IN"|"OUT", partCode, partB, partName, qty, by } newest first, paged/limited

## Frontend
- A (table side): ManageDock items PICKLIST / PACKING; selection modes like HIDE:
  PICKLIST = tick MASTER COIL row or NUMBER COIL row in the coil sub rows; PACKING = tick product rows; PRINT button -> cards.
  PICKLIST opens PantaPickExport straight at step 2 (prop `startAt={2}`), PACKING opens PackingPrint. Remove Excel PRINT PICK LIST entry for pentaPicking stocks. HISTORY for general stocks opens the new history.
- B (editor + card): StockEditor MANAGE STOCK = 2 labelled groups (COIL MAT/PANTA · GENERAL), only the group of the stock type is enabled.
  New PackingPrint.tsx (step = LOGO + layout + PRINT / PDF like PantaPickExport step 2): card = CH logo + company, QR, PART A / PART B, MODEL · CUSTOMER on one line ("-" if empty), PART NO, PRODUCT NAME, DATE (today), QUANTITY/PACK (packSize).
  export function PackingPrint({ req, onClose }: { req: { stkId: number; stockName: string; items: PackCard[] } | null; onClose: () => void })
