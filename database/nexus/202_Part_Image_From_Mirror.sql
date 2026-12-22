/* =====================================================================
   202_Part_Image_From_Mirror.sql  (CHR-Nexus)
   นนท์ขอ (2026-12-21): เอารูปของ B129-00013 มาพลิก (กลับซ้าย-ขวา) แล้วใช้เป็นรูปของ B129-00012
   สิ่งที่เปลี่ยน: Nexus.Parts.ImageFileName ของ PART ปลายทาง เฉพาะแถวที่ยังไม่มีรูป (NULL / ว่าง) เท่านั้น
                  ไม่ทับรูปเดิม ไม่ลบข้อมูล
   ไฟล์รูป: ต้องวางไฟล์ที่พลิกแล้วไว้ใน ImagesRoot ก่อน (เช่น STORE-WIP\STORE-WIP-138.jpg
            = STORE-WIP-94.jpg ของ B129-00013 กลับซ้าย-ขวา ด้วย PIL ImageOps.mirror)
   ใช้ซ้ำ: เปลี่ยน @PartB / @File แล้วรัน · @Commit = 0 = ทดลอง (ROLLBACK) · 1 = บันทึกจริง
   Rollback: 202_Part_Image_From_Mirror_rollback.sql (ตั้งกลับเป็น NULL เฉพาะแถวที่สคริปต์นี้ใส่)
   ===================================================================== */
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
IF DB_NAME() <> N'CHR-Nexus' AND DB_NAME() <> N'CHR-NEXUS'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @PartB  NVARCHAR(50)  = N'B129-00012';
DECLARE @File   NVARCHAR(260) = N'STORE-WIP\STORE-WIP-138.jpg';
DECLARE @Commit BIT = 0;

BEGIN TRAN;
UPDATE Nexus.Parts SET ImageFileName = @File
WHERE PartB = @PartB AND NULLIF(LTRIM(RTRIM(ImageFileName)), N'') IS NULL;
PRINT CONCAT(N'rows filled: ', @@ROWCOUNT);
SELECT PartID, PartB, PartNumber, ImageFileName FROM Nexus.Parts WHERE PartB = @PartB;
IF @Commit = 1 COMMIT; ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back'; END
GO
SET NOEXEC OFF;
