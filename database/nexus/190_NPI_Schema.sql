-- ============================================================================
-- 190_NPI_Schema.sql : NPI • New Product Introduction (SPTT) - schema NPI (CHR-Nexus only, add-only)
--   นนท์ ขอ: ระบบติดตามการเตรียมผลิตชิ้นงานใหม่ (แทน SPTT ของบริษัทพี่น้อง Power Apps + SPTTWebApp.xlsm)
--     โครงการ (Project) -> งาน SPTT#1-#4 (ส่งตรวจ SEND / หัวหน้า ACCEPT / REJECT + ประวัติแก้ไข) -> Production Preparation
--     -> Part Accuracy -> ปัญหา / Top issue -> ไฟล์หลักฐาน / รูป / 3D (PLAN-npi.md ข้อ 2 + ข้อ 9)
--   เปลี่ยนอะไร: สร้าง schema NPI และ 11 ตารางใหม่ (ว่างทั้งหมด) ไม่แตะตาราง / ข้อมูลเดิมของระบบอื่น
--     NPI.Projects · ProjectMembers · TaskTemplates · Parts · Tasks · TaskHistory · PrepItems · AccuracyChecks · Problems · Files · StatusSymbols
--     ผู้ใช้เก็บเป็น UserID NVARCHAR(50) (แสดงชื่อจาก Nexus.Users.FullName) · ลูกค้า = Master.Customers.CustomerCode (ไม่มี FK เหมือน Pallet)
--     ลบ = IsDeleted (soft delete) · สิทธิ์ NpiProject / NpiApprove / NpiAdmin ลงทะเบียนในโค้ด (ไม่เพิ่มแถวใน Nexus.Permissions)
--     ข้อ 9.4: AccuracyChecks มี DieValue / JigValue (ข้อความ 1 / 2 / 3 / N/A) และ Files มี CheckID (รูป / 3D ของแต่ละแถวตรวจ)
--   วิธีใช้ซ้ำ: รันกับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (สร้างเฉพาะตารางที่ยังไม่มี)
--            @Commit = 0 -> dry-run (สร้างแล้ว ROLLBACK แสดงจำนวนตาราง) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = สร้างจริง
--            ต่อด้วย 191_NPI_Seed.sql (สัญลักษณ์สถานะ + รายการงานมาตรฐาน SPTT)
--   Rollback: 190_NPI_Schema_rollback.sql (ลบทั้ง schema NPI - ข้อมูลโครงการทั้งหมดหาย)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'Nexus.Parts', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @before INT = (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'NPI'));
BEGIN TRAN;
IF SCHEMA_ID(N'NPI') IS NULL EXEC (N'CREATE SCHEMA NPI');

IF OBJECT_ID(N'NPI.Projects', N'U') IS NULL
CREATE TABLE NPI.Projects (
    ProjectID        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_Projects PRIMARY KEY,
    ProjectName      NVARCHAR(200)  NOT NULL,
    Description      NVARCHAR(1000) NULL,
    ProjectType      VARCHAR(12)    NOT NULL CONSTRAINT CK_Npi_Projects_Type CHECK (ProjectType IN ('NEW_MODEL','EOP_CHANGE')),
    CustomerCode     NVARCHAR(50)   NOT NULL,
    ModelCode        NVARCHAR(50)   NULL,
    LeaderUserID     NVARCHAR(50)   NOT NULL,
    StartDate        DATE           NULL,
    EndDate          DATE           NULL,
    Status           VARCHAR(12)    NOT NULL CONSTRAINT DF_Npi_Projects_Status DEFAULT 'PLANNING'
                     CONSTRAINT CK_Npi_Projects_Status CHECK (Status IN ('PLANNING','IN_PROGRESS','COMPLETED')),
    TargetSpttPct    DECIMAL(5,2)   NOT NULL CONSTRAINT DF_Npi_Projects_TargetSptt DEFAULT 95,
    TargetPrepPn     INT            NULL,
    TargetAccuracyNg INT            NOT NULL CONSTRAINT DF_Npi_Projects_TargetNg DEFAULT 0,
    ImageFileName    NVARCHAR(260)  NULL,
    CreatedBy        NVARCHAR(50)   NULL,
    CreatedAt        DATETIME       NOT NULL CONSTRAINT DF_Npi_Projects_Created DEFAULT GETDATE(),
    UpdatedBy        NVARCHAR(50)   NULL,
    UpdatedAt        DATETIME       NOT NULL CONSTRAINT DF_Npi_Projects_Updated DEFAULT GETDATE(),
    IsDeleted        BIT            NOT NULL CONSTRAINT DF_Npi_Projects_Deleted DEFAULT 0,
    CONSTRAINT CK_Npi_Projects_Dates CHECK (EndDate IS NULL OR StartDate IS NULL OR EndDate >= StartDate),
    INDEX IX_Npi_Projects_Customer (CustomerCode, Status)
);

IF OBJECT_ID(N'NPI.ProjectMembers', N'U') IS NULL
CREATE TABLE NPI.ProjectMembers (
    ProjectID INT          NOT NULL CONSTRAINT FK_Npi_ProjectMembers_Project REFERENCES NPI.Projects (ProjectID),
    UserID    NVARCHAR(50) NOT NULL,
    CONSTRAINT PK_Npi_ProjectMembers PRIMARY KEY (ProjectID, UserID)
);

IF OBJECT_ID(N'NPI.TaskTemplates', N'U') IS NULL
CREATE TABLE NPI.TaskTemplates (
    TemplateID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_TaskTemplates PRIMARY KEY,
    Stage       TINYINT       NOT NULL CONSTRAINT CK_Npi_TaskTemplates_Stage CHECK (Stage BETWEEN 1 AND 4),
    SectionName NVARCHAR(200) NOT NULL,
    SortNo      INT           NOT NULL CONSTRAINT DF_Npi_TaskTemplates_Sort DEFAULT 0,
    TaskTitle   NVARCHAR(500) NOT NULL,
    Depts       NVARCHAR(100) NULL,
    IsActive    BIT           NOT NULL CONSTRAINT DF_Npi_TaskTemplates_Active DEFAULT 1,
    CreatedBy   NVARCHAR(50)  NULL,
    CreatedAt   DATETIME      NOT NULL CONSTRAINT DF_Npi_TaskTemplates_Created DEFAULT GETDATE(),
    UpdatedBy   NVARCHAR(50)  NULL,
    UpdatedAt   DATETIME      NOT NULL CONSTRAINT DF_Npi_TaskTemplates_Updated DEFAULT GETDATE(),
    INDEX IX_Npi_TaskTemplates_Stage (Stage, SortNo)
);

IF OBJECT_ID(N'NPI.Parts', N'U') IS NULL
CREATE TABLE NPI.Parts (
    NpiPartID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_Parts PRIMARY KEY,
    ProjectID      INT           NOT NULL CONSTRAINT FK_Npi_Parts_Project REFERENCES NPI.Projects (ProjectID),
    SortNo         INT           NOT NULL CONSTRAINT DF_Npi_Parts_Sort DEFAULT 0,
    PartNo         NVARCHAR(100) NOT NULL,
    PartName       NVARCHAR(200) NULL,
    PartType       VARCHAR(8)    NOT NULL CONSTRAINT DF_Npi_Parts_Type DEFAULT 'OTHER'
                   CONSTRAINT CK_Npi_Parts_Type CHECK (PartType IN ('PIPE','BKT','OTHER')),
    PartID         INT           NULL CONSTRAINT FK_Npi_Parts_NexusPart REFERENCES Nexus.Parts (PartID),
    VolumePerMonth INT           NULL,
    ImageFileName  NVARCHAR(260) NULL,
    ModelFileName  NVARCHAR(260) NULL,
    CreatedBy      NVARCHAR(50)  NULL,
    CreatedAt      DATETIME      NOT NULL CONSTRAINT DF_Npi_Parts_Created DEFAULT GETDATE(),
    UpdatedBy      NVARCHAR(50)  NULL,
    UpdatedAt      DATETIME      NOT NULL CONSTRAINT DF_Npi_Parts_Updated DEFAULT GETDATE(),
    IsDeleted      BIT           NOT NULL CONSTRAINT DF_Npi_Parts_Deleted DEFAULT 0,
    INDEX IX_Npi_Parts_Project (ProjectID, SortNo)
);

IF OBJECT_ID(N'NPI.Tasks', N'U') IS NULL
CREATE TABLE NPI.Tasks (
    TaskID         INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_Tasks PRIMARY KEY,
    ProjectID      INT           NOT NULL CONSTRAINT FK_Npi_Tasks_Project REFERENCES NPI.Projects (ProjectID),
    TemplateID     INT           NULL CONSTRAINT FK_Npi_Tasks_Template REFERENCES NPI.TaskTemplates (TemplateID),
    Stage          TINYINT       NOT NULL CONSTRAINT CK_Npi_Tasks_Stage CHECK (Stage BETWEEN 1 AND 4),
    SectionName    NVARCHAR(200) NOT NULL,
    SortNo         INT           NOT NULL CONSTRAINT DF_Npi_Tasks_Sort DEFAULT 0,
    TaskTitle      NVARCHAR(500) NOT NULL,
    Depts          NVARCHAR(100) NULL,
    NpiPartID      INT           NULL CONSTRAINT FK_Npi_Tasks_Part REFERENCES NPI.Parts (NpiPartID),
    StartDate      DATE          NULL,
    FinishDate     DATE          NULL,
    ReviseDate     DATE          NULL,
    ResponseUserID NVARCHAR(50)  NULL,
    Progress       TINYINT       NOT NULL CONSTRAINT DF_Npi_Tasks_Progress DEFAULT 0
                   CONSTRAINT CK_Npi_Tasks_Progress CHECK (Progress IN (0,25,50,75,100)),
    Status         VARCHAR(12)   NOT NULL CONSTRAINT DF_Npi_Tasks_Status DEFAULT 'NOT_STARTED'
                   CONSTRAINT CK_Npi_Tasks_Status CHECK (Status IN ('NOT_STARTED','IN_PROGRESS','SUBMITTED','ACCEPTED','REJECTED')),
    RevisionNo     INT           NOT NULL CONSTRAINT DF_Npi_Tasks_Rev DEFAULT 0,
    LastStatusAt   DATETIME      NULL,
    LastStatusBy   NVARCHAR(50)  NULL,
    Ver            ROWVERSION    NOT NULL,
    CreatedBy      NVARCHAR(50)  NULL,
    CreatedAt      DATETIME      NOT NULL CONSTRAINT DF_Npi_Tasks_Created DEFAULT GETDATE(),
    UpdatedBy      NVARCHAR(50)  NULL,
    UpdatedAt      DATETIME      NOT NULL CONSTRAINT DF_Npi_Tasks_Updated DEFAULT GETDATE(),
    IsDeleted      BIT           NOT NULL CONSTRAINT DF_Npi_Tasks_Deleted DEFAULT 0,
    INDEX IX_Npi_Tasks_Project (ProjectID, Stage, SortNo),
    INDEX IX_Npi_Tasks_Status (Status, ProjectID)
);

IF OBJECT_ID(N'NPI.TaskHistory', N'U') IS NULL
CREATE TABLE NPI.TaskHistory (
    HistoryID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_TaskHistory PRIMARY KEY,
    TaskID     INT            NOT NULL CONSTRAINT FK_Npi_TaskHistory_Task REFERENCES NPI.Tasks (TaskID),
    RevisionNo INT            NOT NULL,
    Action     VARCHAR(10)    NOT NULL CONSTRAINT CK_Npi_TaskHistory_Action CHECK (Action IN ('SUBMIT','ACCEPT','REJECT','REOPEN')),
    Remark     NVARCHAR(1000) NULL,
    Progress   TINYINT        NOT NULL CONSTRAINT DF_Npi_TaskHistory_Progress DEFAULT 0,
    ByUserID   NVARCHAR(50)   NOT NULL,
    At         DATETIME       NOT NULL CONSTRAINT DF_Npi_TaskHistory_At DEFAULT GETDATE(),
    INDEX IX_Npi_TaskHistory_Task (TaskID, HistoryID)
);

IF OBJECT_ID(N'NPI.PrepItems', N'U') IS NULL
CREATE TABLE NPI.PrepItems (
    PrepItemID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_PrepItems PRIMARY KEY,
    NpiPartID    INT          NOT NULL CONSTRAINT FK_Npi_PrepItems_Part REFERENCES NPI.Parts (NpiPartID),
    Milestone    VARCHAR(8)   NOT NULL CONSTRAINT CK_Npi_PrepItems_Milestone CHECK (Milestone IN ('TOOLING','CV','SKK','1A','MPT','QCS','SOP')),
    ItemKey      VARCHAR(12)  NOT NULL,
    SortNo       INT          NOT NULL CONSTRAINT DF_Npi_PrepItems_Sort DEFAULT 0,
    PlanStart    DATE         NULL,
    PlanFinish   DATE         NULL,
    ActualFinish DATE         NULL,
    Progress     TINYINT      NOT NULL CONSTRAINT DF_Npi_PrepItems_Progress DEFAULT 0
                 CONSTRAINT CK_Npi_PrepItems_Progress CHECK (Progress IN (0,25,50,75,100)),
    Result       VARCHAR(8)   NULL CONSTRAINT CK_Npi_PrepItems_Result CHECK (Result IN ('PASS','NOT_PASS')),
    CreatedBy    NVARCHAR(50) NULL,
    CreatedAt    DATETIME     NOT NULL CONSTRAINT DF_Npi_PrepItems_Created DEFAULT GETDATE(),
    UpdatedBy    NVARCHAR(50) NULL,
    UpdatedAt    DATETIME     NOT NULL CONSTRAINT DF_Npi_PrepItems_Updated DEFAULT GETDATE(),
    CONSTRAINT UX_Npi_PrepItems_Key UNIQUE (NpiPartID, Milestone, ItemKey)
);

IF OBJECT_ID(N'NPI.AccuracyChecks', N'U') IS NULL
CREATE TABLE NPI.AccuracyChecks (
    CheckID    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_AccuracyChecks PRIMARY KEY,
    NpiPartID  INT            NOT NULL CONSTRAINT FK_Npi_AccuracyChecks_Part REFERENCES NPI.Parts (NpiPartID),
    Stage      VARCHAR(4)     NOT NULL CONSTRAINT CK_Npi_AccuracyChecks_Stage CHECK (Stage IN ('CV','SKK','1A','MPT','QCS')),
    PlanStart  DATE           NULL,
    PlanFinish DATE           NULL,
    TargetPct  DECIMAL(5,2)   NOT NULL CONSTRAINT DF_Npi_AccuracyChecks_Target DEFAULT 90,
    ActualPct  DECIMAL(5,2)   NULL,
    DieValue   NVARCHAR(10)   NULL,
    JigValue   NVARCHAR(10)   NULL,
    Remark     NVARCHAR(1000) NULL,
    CreatedBy  NVARCHAR(50)   NULL,
    CreatedAt  DATETIME       NOT NULL CONSTRAINT DF_Npi_AccuracyChecks_Created DEFAULT GETDATE(),
    UpdatedBy  NVARCHAR(50)   NULL,
    UpdatedAt  DATETIME       NOT NULL CONSTRAINT DF_Npi_AccuracyChecks_Updated DEFAULT GETDATE(),
    CONSTRAINT UX_Npi_AccuracyChecks_Stage UNIQUE (NpiPartID, Stage)
);

IF OBJECT_ID(N'NPI.Problems', N'U') IS NULL
CREATE TABLE NPI.Problems (
    ProblemID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_Problems PRIMARY KEY,
    ProjectID   INT            NOT NULL CONSTRAINT FK_Npi_Problems_Project REFERENCES NPI.Projects (ProjectID),
    NpiPartID   INT            NULL CONSTRAINT FK_Npi_Problems_Part REFERENCES NPI.Parts (NpiPartID),
    TaskID      INT            NULL CONSTRAINT FK_Npi_Problems_Task REFERENCES NPI.Tasks (TaskID),
    PrepItemID  INT            NULL CONSTRAINT FK_Npi_Problems_Prep REFERENCES NPI.PrepItems (PrepItemID),
    Area        VARCHAR(8)     NOT NULL CONSTRAINT CK_Npi_Problems_Area CHECK (Area IN ('SPTT','PREP','ACCURACY')),
    Title       NVARCHAR(500)  NOT NULL,
    Action      NVARCHAR(1000) NULL,
    OwnerUserID NVARCHAR(50)   NULL,
    DueDate     DATE           NULL,
    Status      VARCHAR(12)    NOT NULL CONSTRAINT DF_Npi_Problems_Status DEFAULT 'WAITING'
                CONSTRAINT CK_Npi_Problems_Status CHECK (Status IN ('WAITING','IN_PROGRESS','COMPLETED')),
    IsTopIssue  BIT            NOT NULL CONSTRAINT DF_Npi_Problems_Top DEFAULT 0,
    CreatedBy   NVARCHAR(50)   NULL,
    CreatedAt   DATETIME       NOT NULL CONSTRAINT DF_Npi_Problems_Created DEFAULT GETDATE(),
    UpdatedBy   NVARCHAR(50)   NULL,
    UpdatedAt   DATETIME       NOT NULL CONSTRAINT DF_Npi_Problems_Updated DEFAULT GETDATE(),
    INDEX IX_Npi_Problems_Project (ProjectID, Status)
);

IF OBJECT_ID(N'NPI.Files', N'U') IS NULL
CREATE TABLE NPI.Files (
    FileID     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Npi_Files PRIMARY KEY,
    ProjectID  INT           NOT NULL CONSTRAINT FK_Npi_Files_Project REFERENCES NPI.Projects (ProjectID),
    TaskID     INT           NULL CONSTRAINT FK_Npi_Files_Task REFERENCES NPI.Tasks (TaskID),
    NpiPartID  INT           NULL CONSTRAINT FK_Npi_Files_Part REFERENCES NPI.Parts (NpiPartID),
    ProblemID  INT           NULL CONSTRAINT FK_Npi_Files_Problem REFERENCES NPI.Problems (ProblemID),
    CheckID    INT           NULL CONSTRAINT FK_Npi_Files_Check REFERENCES NPI.AccuracyChecks (CheckID),
    Kind       VARCHAR(8)    NOT NULL CONSTRAINT CK_Npi_Files_Kind CHECK (Kind IN ('EVIDENCE','EXAM','IMAGE','MODEL')),
    RevisionNo INT           NOT NULL CONSTRAINT DF_Npi_Files_Rev DEFAULT 0,
    FileName   NVARCHAR(260) NOT NULL,
    StoredPath NVARCHAR(400) NOT NULL,
    SizeBytes  BIGINT        NOT NULL CONSTRAINT DF_Npi_Files_Size DEFAULT 0,
    UploadedBy NVARCHAR(50)  NOT NULL,
    UploadedAt DATETIME      NOT NULL CONSTRAINT DF_Npi_Files_At DEFAULT GETDATE(),
    IsDeleted  BIT           NOT NULL CONSTRAINT DF_Npi_Files_Deleted DEFAULT 0,
    INDEX IX_Npi_Files_Task (TaskID, Kind),
    INDEX IX_Npi_Files_Project (ProjectID)
);

IF OBJECT_ID(N'NPI.StatusSymbols', N'U') IS NULL
CREATE TABLE NPI.StatusSymbols (
    Code       VARCHAR(12)   NOT NULL CONSTRAINT PK_Npi_StatusSymbols PRIMARY KEY
               CONSTRAINT CK_Npi_StatusSymbols_Code CHECK (Code IN ('NOT_STARTED','ON_TIME','AT_RISK','DELAY','COMPLETED')),
    Label      NVARCHAR(50)  NOT NULL,
    LabelTh    NVARCHAR(50)  NULL,
    Shape      VARCHAR(10)   NOT NULL CONSTRAINT CK_Npi_StatusSymbols_Shape CHECK (Shape IN ('CIRCLE','TRIANGLE','SQUARE','DIAMOND','CROSS')),
    Color      CHAR(7)       NOT NULL CONSTRAINT CK_Npi_StatusSymbols_Color CHECK (Color LIKE '#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'),
    SortNo     INT           NOT NULL CONSTRAINT DF_Npi_StatusSymbols_Sort DEFAULT 0,
    AtRiskDays INT           NULL,
    UpdatedBy  NVARCHAR(50)  NULL,
    UpdatedAt  DATETIME      NOT NULL CONSTRAINT DF_Npi_StatusSymbols_Updated DEFAULT GETDATE()
);

SELECT @before AS npi_tables_before, (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'NPI')) AS npi_tables_now;
IF @Commit = 1 BEGIN COMMIT; PRINT N'190 COMMITTED: schema NPI ready (next: 191_NPI_Seed.sql)'; END
ELSE BEGIN ROLLBACK; PRINT N'190 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
