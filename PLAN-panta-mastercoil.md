# PLAN: PANTA master coil scanning + data clean-up (2026-12-08) — waiting for นนท์'s decisions

## Today (cite)
- Part: MatchSupplier (ScanProcessor.cs:847) -> FindPart -> GetPartByName (ScanService.cs:163); a single name hit is taken even if it is not in the receiving stock (:203-211) -> cause of wrong-code receipts.
- Deduction: UpdateStockWithDeduct (ScanService.cs:915) is already by coil / master coil (ResolveMother :947/:512, byMotherOnly :970, else HELD :1010).
- Coil register: CoilReceive (:593-636) moves the row and sets PartID to the received part; whole master = MotherCoil NULL (:597).

## Facts
- One master coil is slit into several widths = several STORE-MAT codes (32 masters in PANTA already map to 2+ MAT codes, e.g. CPDB261C -> CD01-1000-0003/0006/0037/0021) -> the MAT code cannot come from the master coil.

## Code changes
- C1: Nexus.Coils.LabelName (MAT_SPEC + DESCRIPTION) filled by IMPORT PENTA apply; PRINT PICK LIST cards use it; slit without it is skipped ("IMPORT PENTA STOCK ก่อน").
- C2: deduct-label (fmt.SourceStkId set) never receives a part that is not in the receiving stock -> NOT DEDUCTED (IN) / error (OUT). Formats 4 and 11 only; 569 IN + 394 OUT real Panta-2 scans never hit this.
- B (whole master coil without MAT part): B1 = show the PANTA full-width part in STORE-MAT (IsShowInMaster=1, up to 69 parts, approval) · B2 = no data change, goes to NOT DEDUCTED and the approver picks the code.
- C3: IMPORT PENTA (i) master-only match in another stock -> NEW (not INVALID); (ii) accept the users' sheet headers incl. "PD CODE (กรอก)" prefilled.

## Data (users' file)
- NO PD CODE 143 rows: 25 codes already in PANTA (125 rows) · 2 parts exist, add PartStocks(16) (3 rows) · 7 codes not in Nexus.Parts (12 rows): 6 in ERP -> add Parts from ERP; CE02-0800-0039 not in ERP -> flag · 2 cells with two codes -> users pick · 1 "scrap" -> skip.
- OTHER STOCK 27 rows: O1 15 already scanned into STORE-MAT (no change) · O3 9 new coils (import as NEW after C3; code = MAT code needs PartStocks(16) for 4 parts, or PANTA full-width code) · O2 3 rows need approval (CTK0472B/C 0 KG in MAT vs 8,565/8,990 at Penta; DCAB3472C 878 MAT vs 4,330 Penta).
- Same material two codes: SCGA440-45 1.4x230x730 -> CE03-1400-0002 (NO PD CODE) vs CE03-1400-0012 (OTHER STOCK).

## Approval sheet
| # | What | Why | Risk | Undo |
|---|---|---|---|---|
| AP1 | Move CTK0472B, CTK0472C MAT -> PANTA (CC07-2300-0011, 8,565/8,990 KG) | Penta still holds them; slits are HELD now | wrong if physically at CHR | backup table + rollback |
| AP2 | DCAB3472C: which stock is right | conflict | wrong total | backup; no script until confirmed |
| AP3 (B1) | IsShowInMaster=1 on up to 69 PANTA parts | whole masters keep the same code in MAT | new rows in MAT list, name ambiguity | backup list -> 0 |

Additive items -> database/nexus/148_Panta_MasterCoil.sql (+ rollback), dry-run first.

## Tests
Replay all real Panta-2 IN/OUT labels in TEST MODE before/after (0 diffs), cases A1-D2, ParseBook on the users' file, checksum before = after.
