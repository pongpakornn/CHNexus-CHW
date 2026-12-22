-- ============================================================================
-- 170_Oee_Alert_Settings.sql : OEE ALERT SETTINGS - which positions receive the OEE chat alerts  (CHR-Nexus only)
--   นนท์ ขอ: แจ้งเตือน OEE (แชท / Toast / กระดิ่ง) ส่งถึง Admin + หัวหน้าทุกตำแหน่งที่มีสิทธิ์ OEE (OeeView) และให้ Admin เลือกตำแหน่งที่รับได้เอง
--   Nexus.OeeAlertSettings = 1 แถว (Id = 1) · Positions = JSON array ของตำแหน่งที่เลือก · ไม่มีแถว / NULL = ค่าเริ่มต้น (Admin + ทุกตำแหน่งที่ขึ้นต้นหัวหน้า / ผู้จัดการ / ประธาน)
--   ตำแหน่งที่เลือกยังต้องมีสิทธิ์ OEE (OeeView) จึงจะได้รับ · Admin (Level 1 / Master Admin) ได้เสมอ
--   add-only: เพิ่มตารางใหม่ 1 ตาราง ไม่ INSERT / UPDATE / DELETE แถวเดิม (ไม่มีแถวเริ่มต้น API ถือว่าเป็นค่าเริ่มต้น)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ · dry-run: ครอบด้วย BEGIN TRAN ... ROLLBACK · ตั้งค่าที่ OEE DASHBOARD / GROUP › ALERT SETTINGS (Admin)
--   Rollback: 170_Oee_Alert_Settings_rollback.sql (ทิ้งตารางนี้ = กลับค่าเริ่มต้น)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON;
GO
IF DB_NAME() NOT LIKE N'CHR-Nexus%' OR OBJECT_ID(N'Nexus.Users', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF OBJECT_ID(N'Nexus.OeeAlertSettings', N'U') IS NULL
    CREATE TABLE Nexus.OeeAlertSettings (
        Id          INT           NOT NULL CONSTRAINT PK_Nexus_OeeAlertSettings PRIMARY KEY CONSTRAINT CK_Nexus_OeeAlertSettings_One CHECK (Id = 1),
        Positions   NVARCHAR(MAX) NULL CONSTRAINT CK_Nexus_OeeAlertSettings_Json CHECK (Positions IS NULL OR ISJSON(Positions) = 1),
        UpdatedBy   VARCHAR(20)   NULL,
        UpdatedDate DATETIME      NOT NULL CONSTRAINT DF_Nexus_OeeAlertSettings_Date DEFAULT (GETDATE())
    );
GO
PRINT N'170 done: Nexus.OeeAlertSettings ready';
GO
SET NOEXEC OFF;
GO
