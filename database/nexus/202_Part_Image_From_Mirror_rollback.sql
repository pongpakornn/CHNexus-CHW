/* 202_Part_Image_From_Mirror_rollback.sql - ล้างรูปที่สคริปต์ 202 ใส่ให้ PART (เฉพาะแถวที่ยังเป็นไฟล์เดียวกัน)
   ไฟล์รูปใน ImagesRoot ไม่ถูกลบ (ลบเองถ้าต้องการ) · @Commit = 0 ทดลอง / 1 บันทึกจริง */
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
IF DB_NAME() <> N'CHR-Nexus' AND DB_NAME() <> N'CHR-NEXUS'
BEGIN RAISERROR(N'Run on CHR-Nexus - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @PartB  NVARCHAR(50)  = N'B129-00012';
DECLARE @File   NVARCHAR(260) = N'STORE-WIP\STORE-WIP-138.jpg';
DECLARE @Commit BIT = 0;
BEGIN TRAN;
UPDATE Nexus.Parts SET ImageFileName = NULL WHERE PartB = @PartB AND ImageFileName = @File;
PRINT CONCAT(N'rows cleared: ', @@ROWCOUNT);
IF @Commit = 1 COMMIT; ELSE BEGIN ROLLBACK; PRINT N'DRY-RUN: rolled back'; END
GO
SET NOEXEC OFF;
