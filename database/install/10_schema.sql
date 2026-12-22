-- 10_schema.sql  CHR-Nexus clean schema (no data). Run after 00_create_db.sql:
--   sqlcmd -S <server> -b -f 65001 -v DbName="CHR-Nexus-CHW" -i 10_schema.sql
-- Generated from a schema-only extract, then cleaned (tools/gen_schema.js); see README.md (dropped objects, stubs).
-- Deliberate change vs. the source: Nexus.Users.Password is NULLable (40_after_first_start.sql clears it; PasswordStore.Check treats NULL as use-the-hash).
:on error exit
SET ANSI_NULLS, ANSI_PADDING, ANSI_WARNINGS, ARITHABORT, CONCAT_NULL_YIELDS_NULL, QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;
GO
USE [$(DbName)];
GO
IF DB_NAME() COLLATE Latin1_General_BIN2 NOT LIKE N'CHR-Nexus%' BEGIN RAISERROR(N'Refused: this script only runs in a database named CHR-Nexus*.', 16, 1); END
GO
CREATE SCHEMA [Bom]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [ChemControl]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [CIMS]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [Core]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [EDP]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [Kanban]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [LG]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [Master]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [Mifc]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [Nexus]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [PC]
    AUTHORIZATION [dbo];
GO
CREATE SCHEMA [ProductionPlan]
    AUTHORIZATION [dbo];
GO
CREATE TABLE [Bom].[StepLines] (
    [LineID] INT            IDENTITY (1, 1) NOT NULL,
    [StepID] INT            NOT NULL,
    [SeqNo]  INT            NOT NULL,
    [Detail] NVARCHAR (500) NOT NULL,
    CONSTRAINT [PK_Bom_StepLines] PRIMARY KEY CLUSTERED ([LineID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Bom_StepLines_Step]
    ON [Bom].[StepLines]([StepID] ASC, [SeqNo] ASC);
GO
CREATE TABLE [Bom].[Steps] (
    [StepID]       INT             IDENTITY (1, 1) NOT NULL,
    [BomID]        INT             NOT NULL,
    [SeqNo]        INT             NOT NULL,
    [KanbanType]   VARCHAR (20)    NULL,
    [Machine]      NVARCHAR (100)  NULL,
    [Material]     NVARCHAR (100)  NULL,
    [PartB]        NVARCHAR (100)  NULL,
    [Process]      NVARCHAR (100)  NULL,
    [Output]       VARCHAR (10)    NOT NULL,
    [Condition]    NVARCHAR (1000) NULL,
    [Remark]       NVARCHAR (500)  NULL,
    [WithdrawKind] VARCHAR (10)    NULL,
    [ItemPartID]   INT             NULL,
    [MotherCoil]   NVARCHAR (50)   NULL,
    [CoilNo]       NVARCHAR (50)   NULL,
    [Qty]          DECIMAL (18, 3) NULL,
    [QtyMode]      VARCHAR (10)    NULL,
    [MachineType]  NVARCHAR (50)   NULL,
    [ZoneID]       INT             NULL,
    [StationID]    INT             NULL,
    [KanbanID]     INT             NULL,
    CONSTRAINT [PK_Bom_Steps] PRIMARY KEY CLUSTERED ([StepID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Bom_Steps_Kanban]
    ON [Bom].[Steps]([KanbanID] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_Bom_Steps_Bom]
    ON [Bom].[Steps]([BomID] ASC, [SeqNo] ASC);
GO
CREATE TABLE [Bom].[Products] (
    [BomID]     INT            IDENTITY (1, 1) NOT NULL,
    [PartID]    INT            NOT NULL,
    [Customer]  NVARCHAR (50)  NULL,
    [Remark]    NVARCHAR (500) NULL,
    [IsActive]  BIT            NOT NULL,
    [CreatedBy] NVARCHAR (50)  NULL,
    [CreatedAt] DATETIME       NOT NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    [UpdatedAt] DATETIME       NULL,
    [PerBox]    INT            NULL,
    [FinalID]   INT            NULL,
    CONSTRAINT [PK_Bom_Products] PRIMARY KEY CLUSTERED ([BomID] ASC),
    CONSTRAINT [UQ_Bom_Products_Part] UNIQUE NONCLUSTERED ([PartID] ASC)
);
GO
CREATE TABLE [ChemControl].[Parameters] (
    [ParamID]    INT             IDENTITY (1, 1) NOT NULL,
    [Code]       NVARCHAR (30)   NOT NULL,
    [Name]       NVARCHAR (150)  NOT NULL,
    [NameTh]     NVARCHAR (200)  NULL,
    [Line]       NVARCHAR (60)   NOT NULL,
    [Process]    NVARCHAR (80)   NULL,
    [Category]   NVARCHAR (30)   NOT NULL,
    [Unit]       NVARCHAR (20)   NULL,
    [SpecMin]    DECIMAL (18, 4) NULL,
    [SpecMax]    DECIMAL (18, 4) NULL,
    [LCL]        DECIMAL (18, 4) NULL,
    [UCL]        DECIMAL (18, 4) NULL,
    [Target]     DECIMAL (18, 4) NULL,
    [Decimals]   TINYINT         NOT NULL,
    [Shifts]     VARCHAR (4)     NOT NULL,
    [DayTimes]   NVARCHAR (100)  NULL,
    [NightTimes] NVARCHAR (100)  NULL,
    [Method]     NVARCHAR (300)  NULL,
    [FormNo]     NVARCHAR (30)   NULL,
    [SortNo]     INT             NOT NULL,
    [IsActive]   BIT             NOT NULL,
    [CreatedBy]  NVARCHAR (20)   NULL,
    [CreatedAt]  DATETIME        NOT NULL,
    [UpdatedBy]  NVARCHAR (20)   NULL,
    [UpdatedAt]  DATETIME        NOT NULL,
    CONSTRAINT [PK_Chem_Parameters] PRIMARY KEY CLUSTERED ([ParamID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_Chem_Parameters_Code]
    ON [ChemControl].[Parameters]([Code] ASC);
GO
CREATE TABLE [ChemControl].[Sheets] (
    [SheetID]     INT           IDENTITY (1, 1) NOT NULL,
    [ParamID]     INT           NOT NULL,
    [PeriodYear]  SMALLINT      NOT NULL,
    [PeriodMonth] TINYINT       NOT NULL,
    [Status]      VARCHAR (12)  NOT NULL,
    [NextSlot]    TINYINT       NULL,
    [SubmittedBy] NVARCHAR (20) NULL,
    [SubmittedAt] DATETIME      NULL,
    [DoneAt]      DATETIME      NULL,
    CONSTRAINT [PK_Chem_Sheets] PRIMARY KEY CLUSTERED ([SheetID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_Chem_Sheets_Period]
    ON [ChemControl].[Sheets]([ParamID] ASC, [PeriodYear] ASC, [PeriodMonth] ASC);
GO
CREATE TABLE [ChemControl].[Actions] (
    [ActionID]    INT             IDENTITY (1, 1) NOT NULL,
    [ParamID]     INT             NOT NULL,
    [ActDate]     DATE            NOT NULL,
    [CheckTime]   VARCHAR (5)     NULL,
    [Problem]     NVARCHAR (500)  NULL,
    [ValueBefore] DECIMAL (18, 4) NULL,
    [ValueAfter]  DECIMAL (18, 4) NULL,
    [Correction]  NVARCHAR (500)  NULL,
    [AdjustTime]  VARCHAR (5)     NULL,
    [Responsible] NVARCHAR (200)  NULL,
    [CreatedBy]   NVARCHAR (20)   NULL,
    [CreatedAt]   DATETIME        NOT NULL,
    [UpdatedBy]   NVARCHAR (20)   NULL,
    [UpdatedAt]   DATETIME        NOT NULL,
    CONSTRAINT [PK_Chem_Actions] PRIMARY KEY CLUSTERED ([ActionID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Chem_Actions_Param]
    ON [ChemControl].[Actions]([ParamID] ASC, [ActDate] ASC);
GO
CREATE TABLE [ChemControl].[SignFlow] (
    [ParamID]     INT             NOT NULL,
    [Slot]        TINYINT         NOT NULL,
    [Mode]        VARCHAR (10)    NOT NULL,
    [Users]       NVARCHAR (2000) NULL,
    [UpdatedBy]   NVARCHAR (50)   NULL,
    [UpdatedDate] DATETIME        NOT NULL,
    CONSTRAINT [PK_Chem_SignFlow] PRIMARY KEY CLUSTERED ([ParamID] ASC, [Slot] ASC)
);
GO
CREATE TABLE [ChemControl].[Signs] (
    [SheetID]  INT            NOT NULL,
    [Slot]     TINYINT        NOT NULL,
    [UserID]   NVARCHAR (50)  NOT NULL,
    [UserName] NVARCHAR (200) NULL,
    [SignedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_Chem_Signs] PRIMARY KEY CLUSTERED ([SheetID] ASC, [Slot] ASC)
);
GO
CREATE TABLE [ChemControl].[Readings] (
    [ReadingID]     INT             IDENTITY (1, 1) NOT NULL,
    [ParamID]       INT             NOT NULL,
    [ReadDate]      DATE            NOT NULL,
    [Shift]         CHAR (1)        NOT NULL,
    [Slot]          TINYINT         NOT NULL,
    [ReadTime]      VARCHAR (5)     NULL,
    [Value]         DECIMAL (18, 4) NOT NULL,
    [InspectorID]   NVARCHAR (20)   NULL,
    [InspectorName] NVARCHAR (200)  NULL,
    [Remark]        NVARCHAR (300)  NULL,
    [CreatedAt]     DATETIME        NOT NULL,
    [UpdatedBy]     NVARCHAR (20)   NULL,
    [UpdatedAt]     DATETIME        NOT NULL,
    CONSTRAINT [PK_Chem_Readings] PRIMARY KEY CLUSTERED ([ReadingID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_Chem_Readings_Slot]
    ON [ChemControl].[Readings]([ParamID] ASC, [ReadDate] ASC, [Shift] ASC, [Slot] ASC)
    INCLUDE([Value], [ReadTime]);
GO
CREATE NONCLUSTERED INDEX [IX_Chem_Readings_Date]
    ON [ChemControl].[Readings]([ReadDate] ASC)
    INCLUDE([ParamID], [Shift], [Slot], [Value]);
GO
CREATE TABLE [EDP].[PartStocks] (
    [StockID]   INT           NOT NULL,
    [PartCol]   VARCHAR (10)  NOT NULL,
    [SortNo]    INT           NOT NULL,
    [UpdatedBy] NVARCHAR (50) NULL,
    [UpdatedAt] DATETIME      NOT NULL,
    CONSTRAINT [PK_EDP_PartStocks] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [EDP].[PlanTemplates] (
    [TPL_ID]    INT            IDENTITY (1, 1) NOT NULL,
    [TPL_NAME]  NVARCHAR (100) NOT NULL,
    [SHIFT]     NVARCHAR (10)  NULL,
    [ROUND_ID]  INT            NULL,
    [REMARK]    NVARCHAR (300) NULL,
    [CREATE_BY] VARCHAR (20)   NULL,
    [CREATE_AT] DATETIME       NOT NULL,
    [UPDATE_AT] DATETIME       NULL,
    [IS_DAILY]  BIT            NOT NULL,
    CONSTRAINT [PK_EDP_TPL] PRIMARY KEY CLUSTERED ([TPL_ID] ASC),
    CONSTRAINT [UQ_EDP_TPL_NAME] UNIQUE NONCLUSTERED ([TPL_NAME] ASC)
);
GO
CREATE TABLE [EDP].[PlanEditLogs] (
    [LOG_ID]       INT            IDENTITY (1, 1) NOT NULL,
    [PLD_ID]       INT            NOT NULL,
    [OLD_CUST]     NVARCHAR (50)  NULL,
    [OLD_PT_NO]    NVARCHAR (100) NULL,
    [OLD_QTY_PLAN] INT            NULL,
    [OLD_HG_PLAN]  INT            NULL,
    [NEW_CUST]     NVARCHAR (50)  NULL,
    [NEW_PT_NO]    NVARCHAR (100) NULL,
    [NEW_QTY_PLAN] INT            NULL,
    [NEW_HG_PLAN]  INT            NULL,
    [IS_PROBLEM]   BIT            NOT NULL,
    [REMARK]       NVARCHAR (500) NULL,
    [EDIT_BY]      NVARCHAR (50)  NULL,
    [EDIT_DATE]    DATETIME       NOT NULL,
    CONSTRAINT [PK_EDP_EDIT_LOG] PRIMARY KEY CLUSTERED ([LOG_ID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_EDP_EDIT_LOG_PLD]
    ON [EDP].[PlanEditLogs]([PLD_ID] ASC);
GO
CREATE TABLE [EDP].[PlanTimeFixLogs] (
    [FIX_ID]         INT              IDENTITY (1, 1) NOT NULL,
    [PLD_ID]         INT              NOT NULL,
    [OLD_TIME_START] NVARCHAR (50)    NULL,
    [NEW_TIME_START] NVARCHAR (50)    NULL,
    [OLD_ROUND_ID]   INT              NULL,
    [NEW_ROUND_ID]   INT              NULL,
    [FIXED_AT]       DATETIME         NOT NULL,
    [OLD_TIME_END]   NVARCHAR (50)    NULL,
    [NEW_TIME_END]   NVARCHAR (50)    NULL,
    [BATCH_ID]       UNIQUEIDENTIFIER NULL,
    [FIX_BY]         NVARCHAR (50)    NULL,
    CONSTRAINT [PK_EDP_TIMEFIX] PRIMARY KEY CLUSTERED ([FIX_ID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_EDP_TIMEFIX_BATCH]
    ON [EDP].[PlanTimeFixLogs]([BATCH_ID] ASC);
GO
CREATE TABLE [EDP].[PlanHeaders] (
    [PLH_ID]    INT           IDENTITY (1, 1) NOT NULL,
    [PLH_DATE]  DATE          NOT NULL,
    [SHIFT]     NVARCHAR (10) NULL,
    [STAT]      NVARCHAR (20) NULL,
    [CREATE_BY] VARCHAR (20)  NULL,
    [CREATE_AT] DATETIME      NULL,
    CONSTRAINT [PK_EDP_PLAN_H] PRIMARY KEY CLUSTERED ([PLH_ID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [IX_EDP_PLAN_H_DATE]
    ON [EDP].[PlanHeaders]([PLH_DATE] ASC, [SHIFT] ASC);
GO
CREATE TABLE [EDP].[PlanTemplateCards] (
    [TPD_ID]     INT          IDENTITY (1, 1) NOT NULL,
    [TPL_ID]     INT          NOT NULL,
    [SEQ]        INT          NOT NULL,
    [PT_ID]      INT          NULL,
    [TIME_START] VARCHAR (20) NULL,
    [TIME_END]   VARCHAR (20) NULL,
    [QTY_PLAN]   INT          NULL,
    [HG_PLAN]    INT          NULL,
    [IS_VISIBLE] BIT          NOT NULL,
    [ROUND_ID]   INT          NULL,
    CONSTRAINT [PK_EDP_TPL_D] PRIMARY KEY CLUSTERED ([TPD_ID] ASC)
);
GO
CREATE TABLE [EDP].[PlanCards] (
    [PLD_ID]          INT             IDENTITY (1, 1) NOT NULL,
    [PLH_ID]          INT             NULL,
    [PT_ID]           INT             NULL,
    [TIME_START]      VARCHAR (20)    NULL,
    [TIME_END]        VARCHAR (20)    NULL,
    [QTY_PLAN]        INT             NULL,
    [HG_PLAN]         INT             NULL,
    [QTY_ACT]         INT             NULL,
    [REMARK]          NVARCHAR (MAX)  NULL,
    [IS_DONE]         BIT             NULL,
    [QTY_DIFF]        INT             NULL,
    [OP_NAME]         NVARCHAR (100)  NULL,
    [CUR_STD_TIME_HG] DECIMAL (10, 2) NULL,
    [HG_ACT]          INT             NULL,
    [TOTAL_TIME_MIN]  DECIMAL (10, 2) NULL,
    [TIME_DIFF_MIN]   FLOAT (53)      NULL,
    [ACCUM_DIFF_MIN]  FLOAT (53)      NULL,
    [IS_VISIBLE]      BIT             NOT NULL,
    [IS_PROBLEM]      BIT             NOT NULL,
    [ROUND_ID]        INT             NULL,
    CONSTRAINT [PK_EDP_PLAN_D] PRIMARY KEY CLUSTERED ([PLD_ID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_EDP_PLAN_D_PLH]
    ON [EDP].[PlanCards]([PLH_ID] ASC, [ROUND_ID] ASC)
    INCLUDE([PT_ID], [IS_DONE], [IS_VISIBLE]);
GO
CREATE TABLE [EDP].[Rounds] (
    [ROUND_ID]   INT NOT NULL,
    [START_HOUR] INT NULL,
    [END_HOUR]   INT NULL,
    CONSTRAINT [PK_EDP_ROUND] PRIMARY KEY CLUSTERED ([ROUND_ID] ASC)
);
GO
CREATE TABLE [EDP].[AlertSettings] (
    [Id]            INT             NOT NULL,
    [Enabled]       BIT             NOT NULL,
    [GraceMinutes]  INT             NOT NULL,
    [RemindMinutes] INT             NOT NULL,
    [OnlyStarted]   BIT             NOT NULL,
    [UpdatedBy]     VARCHAR (20)    NULL,
    [UpdatedDate]   DATETIME        NOT NULL,
    [AlertUsers]    NVARCHAR (MAX)  NULL,
    [SoundOn]       BIT             NOT NULL,
    [SoundId]       INT             NOT NULL,
    [LeadRepeat]    INT             NOT NULL,
    [EndChime]      BIT             NOT NULL,
    [GapSeconds]    INT             NOT NULL,
    [AlarmVolume]   DECIMAL (4, 2)  NOT NULL,
    [VoiceVolume]   DECIMAL (4, 2)  NOT NULL,
    [VoiceRate]     DECIMAL (4, 2)  NOT NULL,
    [MsgTh]         NVARCHAR (1000) NULL,
    [MsgMy]         NVARCHAR (1000) NULL,
    CONSTRAINT [PK_EDP_AlertSettings] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE TABLE [EDP].[ShiftOperators] (
    [PLAN_DATE]     DATE          NOT NULL,
    [SHIFT]         VARCHAR (5)   NOT NULL,
    [OPERATOR_CODE] NVARCHAR (30) NOT NULL,
    [SAVED_BY]      NVARCHAR (50) NULL,
    [SAVED_AT]      DATETIME      NOT NULL,
    CONSTRAINT [PK_ShiftOperators] PRIMARY KEY CLUSTERED ([PLAN_DATE] ASC, [SHIFT] ASC)
);
GO
CREATE TABLE [EDP].[PlanDailySkips] (
    [PLH_DATE]  DATE          NOT NULL,
    [SHIFT]     VARCHAR (10)  NOT NULL,
    [ROUND_ID]  INT           NOT NULL,
    [CREATE_BY] NVARCHAR (50) NULL,
    [CREATE_AT] DATETIME      NOT NULL,
    CONSTRAINT [PK_EDP_PlanDailySkips] PRIMARY KEY CLUSTERED ([PLH_DATE] ASC, [SHIFT] ASC, [ROUND_ID] ASC)
);
GO
CREATE TABLE [EDP].[AlertVoices] (
    [Lang]        VARCHAR (5)     NOT NULL,
    [TextKey]     CHAR (64)       NOT NULL,
    [Text]        NVARCHAR (1000) NOT NULL,
    [Audio]       VARBINARY (MAX) NOT NULL,
    [ContentType] VARCHAR (50)    NOT NULL,
    [UpdatedBy]   VARCHAR (20)    NULL,
    [UpdatedDate] DATETIME        NOT NULL,
    CONSTRAINT [PK_EDP_AlertVoices] PRIMARY KEY CLUSTERED ([Lang] ASC, [TextKey] ASC)
);
GO
CREATE TABLE [Kanban].[OrderSteps] (
    [OrderID] INT            NOT NULL,
    [Seq]     INT            NOT NULL,
    [Zone]    NVARCHAR (50)  NOT NULL,
    [Point]   NVARCHAR (100) NOT NULL,
    CONSTRAINT [PK_OrderSteps] PRIMARY KEY CLUSTERED ([OrderID] ASC, [Seq] ASC)
);
GO
CREATE TABLE [Kanban].[StationState] (
    [OrderID]   INT            NOT NULL,
    [StepSeq]   INT            NOT NULL,
    [Mode]      NVARCHAR (12)  NOT NULL,
    [ModeSince] DATETIME       NOT NULL,
    [Reason]    NVARCHAR (200) NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    CONSTRAINT [PK_StationState] PRIMARY KEY CLUSTERED ([OrderID] ASC, [StepSeq] ASC)
);
GO
CREATE TABLE [Kanban].[Kanbans] (
    [KanbanID]     INT             IDENTITY (1, 1) NOT NULL,
    [KanbanCode]   NVARCHAR (50)   NOT NULL,
    [KanbanName]   NVARCHAR (200)  NOT NULL,
    [CustomerCode] NVARCHAR (50)   NULL,
    [PerBox]       INT             NOT NULL,
    [OrderQty]     INT             NOT NULL,
    [Zone]         NVARCHAR (50)   NULL,
    [Note]         NVARCHAR (300)  NULL,
    [CreatedBy]    NVARCHAR (50)   NULL,
    [CreatedDate]  DATETIME        NOT NULL,
    [UpdatedBy]    NVARCHAR (50)   NULL,
    [UpdatedDate]  DATETIME        NOT NULL,
    [PartID]       INT             NULL,
    [PartA]        NVARCHAR (50)   NULL,
    [PartNo]       NVARCHAR (100)  NULL,
    [FormulaID]    INT             NULL,
    [KanbanType]   NVARCHAR (20)   NOT NULL,
    [BomID]        INT             NULL,
    [WithdrawKind] VARCHAR (10)    NULL,
    [QtyMode]      VARCHAR (10)    NULL,
    [StdQty]       DECIMAL (18, 3) NULL,
    [MachineType]  NVARCHAR (50)   NULL,
    [MachineCode]  NVARCHAR (50)   NULL,
    CONSTRAINT [PK_Kanbans] PRIMARY KEY CLUSTERED ([KanbanID] ASC),
    CONSTRAINT [UX_Kanbans_Code] UNIQUE NONCLUSTERED ([KanbanCode] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Kanbans_Bom]
    ON [Kanban].[Kanbans]([BomID] ASC);
GO
CREATE TABLE [Kanban].[Scans] (
    [ScanID]            INT           IDENTITY (1, 1) NOT NULL,
    [KanbanID]          INT           NOT NULL,
    [Qty]               INT           NOT NULL,
    [RefNo]             NVARCHAR (50) NULL,
    [CreatedBy]         NVARCHAR (50) NULL,
    [CreatedAt]         DATETIME      NOT NULL,
    [Source]            VARCHAR (10)  NULL,
    [ScanTransactionID] INT           NULL,
    CONSTRAINT [PK_Scans] PRIMARY KEY CLUSTERED ([ScanID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Scans_ScanTx]
    ON [Kanban].[Scans]([ScanTransactionID] ASC, [KanbanID] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_Scans_Kanban]
    ON [Kanban].[Scans]([KanbanID] ASC)
    INCLUDE([Qty]);
GO
CREATE TABLE [Kanban].[AccClears] (
    [ClearID]   INT           IDENTITY (1, 1) NOT NULL,
    [KanbanID]  INT           NOT NULL,
    [Qty]       INT           NOT NULL,
    [ClearedBy] NVARCHAR (50) NULL,
    [ClearedAt] DATETIME      NOT NULL,
    CONSTRAINT [PK_AccClears] PRIMARY KEY CLUSTERED ([ClearID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_AccClears_Kanban]
    ON [Kanban].[AccClears]([KanbanID] ASC)
    INCLUDE([Qty], [ClearedAt]);
GO
CREATE TABLE [Kanban].[FlowSteps] (
    [KanbanID] INT            NOT NULL,
    [Seq]      INT            NOT NULL,
    [Zone]     NVARCHAR (50)  NOT NULL,
    [Point]    NVARCHAR (100) NOT NULL,
    CONSTRAINT [PK_FlowSteps] PRIMARY KEY CLUSTERED ([KanbanID] ASC, [Seq] ASC)
);
GO
CREATE TABLE [Kanban].[StationAccounts] (
    [UserID]    NVARCHAR (50)  NOT NULL,
    [PointCode] NVARCHAR (100) NOT NULL,
    [Zone]      NVARCHAR (50)  NOT NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    [UpdatedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_StationAccounts] PRIMARY KEY CLUSTERED ([UserID] ASC),
    CONSTRAINT [UX_StationAccounts_Point] UNIQUE NONCLUSTERED ([PointCode] ASC)
);
GO
CREATE TABLE [Kanban].[Receipts] (
    [ReceiptID]  INT           IDENTITY (1, 1) NOT NULL,
    [KanbanID]   INT           NOT NULL,
    [Qty]        INT           NOT NULL,
    [Status]     NVARCHAR (10) NOT NULL,
    [OrderID]    INT           NULL,
    [IsAuto]     BIT           NOT NULL,
    [ReceivedBy] NVARCHAR (50) NULL,
    [ReceivedAt] DATETIME      NOT NULL,
    CONSTRAINT [PK_Receipts] PRIMARY KEY CLUSTERED ([ReceiptID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Receipts_Kanban]
    ON [Kanban].[Receipts]([KanbanID] ASC)
    INCLUDE([Qty], [Status]);
GO
CREATE TABLE [Kanban].[Cards] (
    [CardID]        INT            IDENTITY (1, 1) NOT NULL,
    [OrderID]       INT            NOT NULL,
    [Seq]           INT            NOT NULL,
    [StepIndex]     INT            NOT NULL,
    [Status]        NVARCHAR (10)  NOT NULL,
    [UpdatedAt]     DATETIME       NOT NULL,
    [Released]      BIT            NOT NULL,
    [AssignedPoint] NVARCHAR (100) NULL,
    [AssignedBy]    NVARCHAR (50)  NULL,
    [AssignedAt]    DATETIME       NULL,
    CONSTRAINT [PK_Cards] PRIMARY KEY CLUSTERED ([CardID] ASC),
    CONSTRAINT [UX_Cards_Order_Seq] UNIQUE NONCLUSTERED ([OrderID] ASC, [Seq] ASC)
);
GO
CREATE TABLE [Kanban].[StationSessions] (
    [SessionID]      INT            IDENTITY (1, 1) NOT NULL,
    [PointCode]      NVARCHAR (100) NOT NULL,
    [Zone]           NVARCHAR (50)  NULL,
    [OperatorUserID] NVARCHAR (50)  NOT NULL,
    [StationUserID]  NVARCHAR (50)  NOT NULL,
    [LoginAt]        DATETIME       NOT NULL,
    [LogoutAt]       DATETIME       NULL,
    CONSTRAINT [PK_StationSessions] PRIMARY KEY CLUSTERED ([SessionID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_StationSessions_Point]
    ON [Kanban].[StationSessions]([PointCode] ASC, [StationUserID] ASC)
    INCLUDE([OperatorUserID], [LoginAt], [LogoutAt]);
GO
CREATE TABLE [Kanban].[Rules] (
    [KanbanID]    INT           NOT NULL,
    [TargetQty]   INT           NOT NULL,
    [AutoReceive] BIT           NOT NULL,
    [UpdatedBy]   NVARCHAR (50) NULL,
    [UpdatedDate] DATETIME      NOT NULL,
    CONSTRAINT [PK_Rules] PRIMARY KEY CLUSTERED ([KanbanID] ASC)
);
GO
CREATE TABLE [Kanban].[KanbanTypes] (
    [Code]      NVARCHAR (20)  NOT NULL,
    [NameTh]    NVARCHAR (100) NOT NULL,
    [SortOrder] INT            NOT NULL,
    [IsActive]  BIT            NOT NULL,
    CONSTRAINT [PK_KanbanTypes] PRIMARY KEY CLUSTERED ([Code] ASC)
);
GO
CREATE TABLE [Kanban].[PointState] (
    [PointCode] NVARCHAR (100) NOT NULL,
    [Mode]      NVARCHAR (12)  NOT NULL,
    [ModeSince] DATETIME       NOT NULL,
    [Reason]    NVARCHAR (200) NULL,
    [CardID]    INT            NULL,
    [OrderID]   INT            NULL,
    [StepSeq]   INT            NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    [ReasonID]  INT            NULL,
    CONSTRAINT [PK_PointState] PRIMARY KEY CLUSTERED ([PointCode] ASC)
);
GO
CREATE TABLE [Kanban].[WorkLogs] (
    [LogID]         INT            IDENTITY (1, 1) NOT NULL,
    [OrderID]       INT            NOT NULL,
    [StepSeq]       INT            NOT NULL,
    [Kind]          NVARCHAR (12)  NOT NULL,
    [Seconds]       INT            NOT NULL,
    [CardID]        INT            NULL,
    [Reason]        NVARCHAR (200) NULL,
    [CreatedBy]     NVARCHAR (50)  NULL,
    [CreatedAt]     DATETIME       NOT NULL,
    [PointCode]     NVARCHAR (100) NULL,
    [OperatorID]    NVARCHAR (50)  NULL,
    [StationUserID] NVARCHAR (50)  NULL,
    [ReasonID]      INT            NULL,
    CONSTRAINT [PK_WorkLogs] PRIMARY KEY CLUSTERED ([LogID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_WorkLogs_CreatedAt]
    ON [Kanban].[WorkLogs]([CreatedAt] ASC)
    INCLUDE([PointCode], [Kind], [Seconds], [ReasonID], [Reason], [OrderID], [CardID], [OperatorID]);
GO
CREATE NONCLUSTERED INDEX [IX_WorkLogs_Point]
    ON [Kanban].[WorkLogs]([PointCode] ASC, [CreatedAt] ASC)
    INCLUDE([Kind], [Seconds]);
GO
CREATE NONCLUSTERED INDEX [IX_WorkLogs_Step]
    ON [Kanban].[WorkLogs]([OrderID] ASC, [StepSeq] ASC)
    INCLUDE([Kind], [Seconds]);
GO
CREATE TABLE [Kanban].[Formulas] (
    [FormulaID]    INT            IDENTITY (1, 1) NOT NULL,
    [FormulaName]  NVARCHAR (100) NOT NULL,
    [RoundMode]    NVARCHAR (10)  NOT NULL,
    [AllowancePct] DECIMAL (5, 2) NOT NULL,
    [IsDefault]    BIT            NOT NULL,
    [CreatedBy]    NVARCHAR (50)  NULL,
    [CreatedDate]  DATETIME       NOT NULL,
    [UpdatedBy]    NVARCHAR (50)  NULL,
    [UpdatedDate]  DATETIME       NOT NULL,
    CONSTRAINT [PK_KFormulas] PRIMARY KEY CLUSTERED ([FormulaID] ASC),
    CONSTRAINT [UX_KFormulas_Name] UNIQUE NONCLUSTERED ([FormulaName] ASC)
);
GO
CREATE TABLE [Kanban].[Orders] (
    [OrderID]      INT           IDENTITY (1, 1) NOT NULL,
    [KanbanID]     INT           NOT NULL,
    [Qty]          INT           NOT NULL,
    [PerBox]       INT           NOT NULL,
    [Cards]        INT           NOT NULL,
    [FlowMode]     NVARCHAR (10) NOT NULL,
    [PlannedStart] DATETIME      NULL,
    [CreatedBy]    NVARCHAR (50) NULL,
    [CreatedAt]    DATETIME      NOT NULL,
    CONSTRAINT [PK_Orders] PRIMARY KEY CLUSTERED ([OrderID] ASC)
);
GO
CREATE TABLE [Kanban].[CardStepPcs] (
    [CardID]      INT            NOT NULL,
    [StepSeq]     INT            NOT NULL,
    [OrderID]     INT            NOT NULL,
    [PointCode]   NVARCHAR (100) NULL,
    [FgPcs]       INT            NOT NULL,
    [NgPcs]       INT            NOT NULL,
    [CompletedAt] DATETIME       NULL,
    [UpdatedAt]   DATETIME       NOT NULL,
    CONSTRAINT [PK_CardStepPcs] PRIMARY KEY CLUSTERED ([CardID] ASC, [StepSeq] ASC)
);
GO
CREATE TABLE [Kanban].[CardMoves] (
    [MoveID]        INT              IDENTITY (1, 1) NOT NULL,
    [CardID]        INT              NOT NULL,
    [OrderID]       INT              NOT NULL,
    [StepSeq]       INT              NOT NULL,
    [Result]        NVARCHAR (2)     NOT NULL,
    [CreatedBy]     NVARCHAR (50)    NULL,
    [CreatedAt]     DATETIME         NOT NULL,
    [PointCode]     NVARCHAR (100)   NULL,
    [OperatorID]    NVARCHAR (50)    NULL,
    [StationUserID] NVARCHAR (50)    NULL,
    [ReqKey]        UNIQUEIDENTIFIER NULL,
    [ReasonID]      INT              NULL,
    CONSTRAINT [PK_CardMoves] PRIMARY KEY CLUSTERED ([MoveID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_CardMoves_Step]
    ON [Kanban].[CardMoves]([OrderID] ASC, [StepSeq] ASC)
    INCLUDE([Result]);
GO
CREATE NONCLUSTERED INDEX [IX_CardMoves_Point]
    ON [Kanban].[CardMoves]([PointCode] ASC, [CreatedAt] ASC)
    INCLUDE([Result]);
GO
CREATE NONCLUSTERED INDEX [IX_CardMoves_CreatedAt]
    ON [Kanban].[CardMoves]([CreatedAt] ASC)
    INCLUDE([PointCode], [Result], [ReasonID], [OrderID], [CardID], [StepSeq], [OperatorID]);
GO
CREATE NONCLUSTERED INDEX [IX_CardMoves_ReqKey]
    ON [Kanban].[CardMoves]([ReqKey] ASC);
GO
CREATE TABLE [Kanban].[ProblemReasons] (
    [ReasonID]  INT            IDENTITY (1, 1) NOT NULL,
    [GroupCode] NVARCHAR (30)  NOT NULL,
    [GroupSort] INT            NOT NULL,
    [Reason]    NVARCHAR (200) NOT NULL,
    [SortOrder] INT            NOT NULL,
    [IsActive]  BIT            NOT NULL,
    [CreatedAt] DATETIME       NOT NULL,
    [Kind]      NVARCHAR (20)  NULL,
    CONSTRAINT [PK_ProblemReasons] PRIMARY KEY CLUSTERED ([ReasonID] ASC),
    CONSTRAINT [UQ_ProblemReasons] UNIQUE NONCLUSTERED ([GroupCode] ASC, [Reason] ASC)
);
GO
CREATE TABLE [LG].[DsItems] (
    [ItemID]    INT             IDENTITY (1, 1) NOT NULL,
    [Customer]  NVARCHAR (100)  NOT NULL,
    [PartID]    INT             NULL,
    [PartNo]    NVARCHAR (60)   NOT NULL,
    [SortNo]    INT             NOT NULL,
    [PO]        NVARCHAR (60)   NULL,
    [OrderQty]  DECIMAL (18, 2) NULL,
    [IsDeleted] BIT             NOT NULL,
    [CreatedBy] NVARCHAR (50)   NOT NULL,
    [CreatedAt] DATETIME        NOT NULL,
    CONSTRAINT [PK_LG_DsItems] PRIMARY KEY CLUSTERED ([ItemID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_LG_DsItems_PartNo]
    ON [LG].[DsItems]([Customer] ASC, [PartNo] ASC) WHERE ([IsDeleted]=(0) AND [PartID] IS NULL);
GO
CREATE NONCLUSTERED INDEX [IX_LG_DsItems_Cust]
    ON [LG].[DsItems]([Customer] ASC, [SortNo] ASC) WHERE ([IsDeleted]=(0));
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_LG_DsItems_Part]
    ON [LG].[DsItems]([Customer] ASC, [PartID] ASC) WHERE ([IsDeleted]=(0) AND [PartID] IS NOT NULL);
GO
CREATE TABLE [LG].[DsCells] (
    [ItemID]    INT             NOT NULL,
    [MonthRef]  DATE            NOT NULL,
    [RowKind]   VARCHAR (5)     NOT NULL,
    [Day]       TINYINT         NOT NULL,
    [Qty]       DECIMAL (18, 2) NOT NULL,
    [UpdatedBy] NVARCHAR (50)   NULL,
    [UpdatedAt] DATETIME        NOT NULL,
    CONSTRAINT [PK_LG_DsCells] PRIMARY KEY CLUSTERED ([ItemID] ASC, [MonthRef] ASC, [RowKind] ASC, [Day] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_LG_DsCells_Month]
    ON [LG].[DsCells]([MonthRef] ASC)
    INCLUDE([ItemID]);
GO
CREATE TABLE [LG].[DsRows] (
    [MonthRef] DATE            NOT NULL,
    [Customer] NVARCHAR (100)  NOT NULL,
    [PartNo]   NVARCHAR (60)   NOT NULL,
    [RowKind]  VARCHAR (5)     NOT NULL,
    [Day]      TINYINT         NOT NULL,
    [Qty]      DECIMAL (18, 2) NOT NULL,
    [PO]       NVARCHAR (60)   NULL,
    [OrderQty] DECIMAL (18, 2) NULL,
    [SortNo]   INT             NOT NULL,
    [FileID]   INT             NOT NULL,
    CONSTRAINT [PK_LG_DsRows] PRIMARY KEY CLUSTERED ([MonthRef] ASC, [Customer] ASC, [SortNo] ASC, [RowKind] ASC, [Day] ASC)
);
GO
CREATE TABLE [LG].[DsFiles] (
    [FileID]       INT            IDENTITY (1, 1) NOT NULL,
    [MonthRef]     DATE           NOT NULL,
    [FileName]     NVARCHAR (260) NOT NULL,
    [Sheets]       NVARCHAR (MAX) NULL,
    [Parts]        INT            NOT NULL,
    [Cells]        INT            NOT NULL,
    [ImportedBy]   NVARCHAR (50)  NOT NULL,
    [ImportedDate] DATETIME       NOT NULL,
    CONSTRAINT [PK_LG_DsFiles] PRIMARY KEY CLUSTERED ([FileID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_LG_DsFiles_Month]
    ON [LG].[DsFiles]([MonthRef] ASC, [FileID] DESC);
GO
CREATE TABLE [Master].[Machines] (
    [MachineID]     INT            IDENTITY (1, 1) NOT NULL,
    [MachineCode]   NVARCHAR (50)  NOT NULL,
    [MachineName]   NVARCHAR (200) NULL,
    [MachineType]   NVARCHAR (50)  NOT NULL,
    [MachineZone]   NVARCHAR (50)  NULL,
    [SetupMin]      DECIMAL (9, 2) NULL,
    [ChangeMoldMin] DECIMAL (9, 2) NULL,
    [SpeedSph]      INT            NULL,
    [Status]        NVARCHAR (10)  NOT NULL,
    [CreatedBy]     NVARCHAR (50)  NULL,
    [CreatedDate]   DATETIME       NOT NULL,
    [UpdatedBy]     NVARCHAR (50)  NULL,
    [UpdatedDate]   DATETIME       NOT NULL,
    CONSTRAINT [PK_Machines] PRIMARY KEY CLUSTERED ([MachineID] ASC),
    CONSTRAINT [UX_Machines_Code] UNIQUE NONCLUSTERED ([MachineCode] ASC)
);
GO
CREATE TABLE [Master].[LineSideStores] (
    [StoreID]     INT            IDENTITY (1, 1) NOT NULL,
    [StoreCode]   NVARCHAR (50)  NOT NULL,
    [StoreName]   NVARCHAR (200) NULL,
    [Status]      NVARCHAR (10)  NOT NULL,
    [CreatedBy]   NVARCHAR (50)  NULL,
    [CreatedDate] DATETIME       NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    [StoreType]   NVARCHAR (10)  NOT NULL,
    [NextStoreID] INT            NULL,
    CONSTRAINT [PK_LineSideStores] PRIMARY KEY CLUSTERED ([StoreID] ASC),
    CONSTRAINT [UX_LineSideStores_Code] UNIQUE NONCLUSTERED ([StoreCode] ASC)
);
GO
CREATE TABLE [Master].[Suppliers] (
    [SupplierID]   INT            IDENTITY (1, 1) NOT NULL,
    [SupplierCode] NVARCHAR (50)  NOT NULL,
    [SupplierName] NVARCHAR (200) NULL,
    [IsActive]     BIT            NOT NULL,
    [CreatedBy]    NVARCHAR (50)  NULL,
    [CreatedDate]  DATETIME       NOT NULL,
    [UpdatedBy]    NVARCHAR (50)  NULL,
    [UpdatedDate]  DATETIME       NOT NULL,
    CONSTRAINT [PK_Suppliers] PRIMARY KEY CLUSTERED ([SupplierID] ASC),
    CONSTRAINT [UX_Suppliers_Code] UNIQUE NONCLUSTERED ([SupplierCode] ASC)
);
GO
CREATE TABLE [Master].[ProductionZones] (
    [ZoneID]      INT            IDENTITY (1, 1) NOT NULL,
    [ZoneCode]    NVARCHAR (50)  NOT NULL,
    [ZoneName]    NVARCHAR (200) NULL,
    [StoreID]     INT            NULL,
    [Status]      NVARCHAR (10)  NOT NULL,
    [CreatedBy]   NVARCHAR (50)  NULL,
    [CreatedDate] DATETIME       NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    [Division]    NVARCHAR (100) NULL,
    [SortNo]      INT            NULL,
    CONSTRAINT [PK_ProductionZones] PRIMARY KEY CLUSTERED ([ZoneID] ASC),
    CONSTRAINT [UX_ProductionZones_Code] UNIQUE NONCLUSTERED ([ZoneCode] ASC)
);
GO
CREATE TABLE [Master].[Customers] (
    [CustomerID]       INT            IDENTITY (1, 1) NOT NULL,
    [CustomerCode]     NVARCHAR (50)  NOT NULL,
    [CustomerName]     NVARCHAR (200) NULL,
    [IsActive]         BIT            NOT NULL,
    [CreatedBy]        NVARCHAR (50)  NULL,
    [CreatedDate]      DATETIME       NOT NULL,
    [UpdatedBy]        NVARCHAR (50)  NULL,
    [UpdatedDate]      DATETIME       NOT NULL,
    [CustomerNameThai] NVARCHAR (200) NULL,
    CONSTRAINT [PK_Customers] PRIMARY KEY CLUSTERED ([CustomerID] ASC),
    CONSTRAINT [UX_Customers_Code] UNIQUE NONCLUSTERED ([CustomerCode] ASC)
);
GO
CREATE TABLE [Master].[Molds] (
    [MoldID]         INT            IDENTITY (1, 1) NOT NULL,
    [MoldCode]       NVARCHAR (50)  NOT NULL,
    [MoldName]       NVARCHAR (200) NULL,
    [OwnerType]      NVARCHAR (10)  NOT NULL,
    [CustomerCode]   NVARCHAR (50)  NULL,
    [MoldZone]       NVARCHAR (50)  NULL,
    [PartsPerStroke] INT            NULL,
    [Status]         NVARCHAR (10)  NOT NULL,
    [CreatedBy]      NVARCHAR (50)  NULL,
    [CreatedDate]    DATETIME       NOT NULL,
    [UpdatedBy]      NVARCHAR (50)  NULL,
    [UpdatedDate]    DATETIME       NOT NULL,
    CONSTRAINT [PK_Molds] PRIMARY KEY CLUSTERED ([MoldID] ASC),
    CONSTRAINT [UX_Molds_Code] UNIQUE NONCLUSTERED ([MoldCode] ASC)
);
GO
CREATE TABLE [Master].[CompanyBreaks] (
    [BreakID]     INT            IDENTITY (1, 1) NOT NULL,
    [BreakName]   NVARCHAR (100) NOT NULL,
    [Shift]       NVARCHAR (5)   NOT NULL,
    [StartTime]   TIME (0)       NOT NULL,
    [EndTime]     TIME (0)       NOT NULL,
    [IsActive]    BIT            NOT NULL,
    [CreatedBy]   NVARCHAR (50)  NULL,
    [CreatedDate] DATETIME       NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    CONSTRAINT [PK_CompanyBreaks] PRIMARY KEY CLUSTERED ([BreakID] ASC)
);
GO
CREATE TABLE [Master].[Workstations] (
    [StationID]   INT            IDENTITY (1, 1) NOT NULL,
    [ZoneID]      INT            NOT NULL,
    [StationCode] NVARCHAR (50)  NOT NULL,
    [StationName] NVARCHAR (200) NULL,
    [MachineCode] NVARCHAR (50)  NULL,
    [Operators]   INT            NOT NULL,
    [Status]      NVARCHAR (10)  NOT NULL,
    [CreatedBy]   NVARCHAR (50)  NULL,
    [CreatedDate] DATETIME       NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    [StoreID]     INT            NULL,
    [FinalID]     INT            NULL,
    [NextZoneID]  INT            NULL,
    CONSTRAINT [PK_Workstations] PRIMARY KEY CLUSTERED ([StationID] ASC),
    CONSTRAINT [UX_Workstations_Code] UNIQUE NONCLUSTERED ([StationCode] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Workstations_Zone]
    ON [Master].[Workstations]([ZoneID] ASC);
GO
CREATE TABLE [Mifc].[Charts] (
    [Id]          INT             IDENTITY (1, 1) NOT NULL,
    [Code]        NVARCHAR (50)   NOT NULL,
    [Name]        NVARCHAR (200)  NOT NULL,
    [LineName]    NVARCHAR (200)  NULL,
    [PartNo]      NVARCHAR (200)  NULL,
    [PartName]    NVARCHAR (200)  NULL,
    [ChartType]   NVARCHAR (20)   NOT NULL,
    [Status]      NVARCHAR (20)   NOT NULL,
    [Description] NVARCHAR (1000) NULL,
    [FlowJson]    NVARCHAR (MAX)  NULL,
    [NodeCount]   INT             NOT NULL,
    [EdgeCount]   INT             NOT NULL,
    [Version]     INT             NOT NULL,
    [CreatedBy]   NVARCHAR (50)   NOT NULL,
    [CreatedAt]   DATETIME        NOT NULL,
    [UpdatedBy]   NVARCHAR (50)   NOT NULL,
    [UpdatedAt]   DATETIME        NOT NULL,
    [IsDeleted]   BIT             NOT NULL,
    [Customer]    NVARCHAR (50)   NULL,
    CONSTRAINT [PK_MifcCharts] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MifcCharts_Code]
    ON [Mifc].[Charts]([Code] ASC) WHERE ([IsDeleted]=(0));
GO
CREATE NONCLUSTERED INDEX [IX_MifcCharts_UpdatedAt]
    ON [Mifc].[Charts]([UpdatedAt] DESC) WHERE ([IsDeleted]=(0));
GO
CREATE TABLE [Mifc].[Tools] (
    [Id]        INT            IDENTITY (1, 1) NOT NULL,
    [Kind]      NVARCHAR (10)  NOT NULL,
    [ToolKey]   NVARCHAR (80)  NOT NULL,
    [Name]      NVARCHAR (100) NOT NULL,
    [Category]  NVARCHAR (60)  NULL,
    [ImageFile] NVARCHAR (100) NULL,
    [Props]     NVARCHAR (MAX) NULL,
    [IsBuiltIn] BIT            NOT NULL,
    [IsActive]  BIT            NOT NULL,
    [SortNo]    INT            NOT NULL,
    [CreatedBy] NVARCHAR (50)  NOT NULL,
    [CreatedAt] DATETIME       NOT NULL,
    [UpdatedBy] NVARCHAR (50)  NOT NULL,
    [UpdatedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_MifcTools] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MifcTools_Key]
    ON [Mifc].[Tools]([Kind] ASC, [ToolKey] ASC);
GO
CREATE TABLE [Mifc].[ChartHistories] (
    [Id]        INT            IDENTITY (1, 1) NOT NULL,
    [ChartId]   INT            NOT NULL,
    [Version]   INT            NOT NULL,
    [Action]    NVARCHAR (20)  NOT NULL,
    [FlowJson]  NVARCHAR (MAX) NULL,
    [ChangedBy] NVARCHAR (50)  NOT NULL,
    [ChangedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_MifcChartHistories] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_MifcChartHistories_Chart]
    ON [Mifc].[ChartHistories]([ChartId] ASC, [Id] DESC);
GO
CREATE TABLE [Nexus].[CustomerWorkdays] (
    [CustomerCode] NVARCHAR (100) NOT NULL,
    [WorkDate]     DATE           NOT NULL,
    [UpdatedBy]    VARCHAR (20)   NULL,
    [UpdatedDate]  DATETIME       NOT NULL,
    CONSTRAINT [PK_MST_CUST_WORKDAY] PRIMARY KEY CLUSTERED ([CustomerCode] ASC, [WorkDate] ASC)
);
GO
CREATE TABLE [Nexus].[PartFieldOptions] (
    [OptionID]  INT            IDENTITY (1, 1) NOT NULL,
    [FieldID]   INT            NOT NULL,
    [Value]     NVARCHAR (200) NOT NULL,
    [SortNo]    INT            NOT NULL,
    [CreatedAt] DATETIME2 (0)  NOT NULL,
    [CreatedBy] NVARCHAR (50)  NULL,
    CONSTRAINT [PK_PartFieldOptions] PRIMARY KEY CLUSTERED ([OptionID] ASC),
    CONSTRAINT [UQ_PartFieldOptions_Value] UNIQUE NONCLUSTERED ([FieldID] ASC, [Value] ASC)
);
GO
CREATE TABLE [Nexus].[StockBarcodeFormats] (
    [StockID]  INT NOT NULL,
    [FormatID] INT NOT NULL,
    CONSTRAINT [PK_MST_STOCK_FMT] PRIMARY KEY CLUSTERED ([StockID] ASC, [FormatID] ASC)
);
GO
CREATE TABLE [Nexus].[PartDocuments] (
    [DocID]       INT            IDENTITY (1, 1) NOT NULL,
    [PartID]      INT            NOT NULL,
    [DocType]     NVARCHAR (20)  NOT NULL,
    [FileName]    NVARCHAR (260) NOT NULL,
    [StoredName]  NVARCHAR (100) NOT NULL,
    [ContentType] NVARCHAR (100) NOT NULL,
    [SizeBytes]   BIGINT         NOT NULL,
    [Version]     INT            NOT NULL,
    [IsActive]    BIT            NOT NULL,
    [UploadedBy]  NVARCHAR (50)  NULL,
    [UploadedAt]  DATETIME       NOT NULL,
    [Seq]         INT            NOT NULL,
    CONSTRAINT [PK_PartDocuments] PRIMARY KEY CLUSTERED ([DocID] ASC),
    CONSTRAINT [UX_PartDocuments_Ver] UNIQUE NONCLUSTERED ([PartID] ASC, [DocType] ASC, [Version] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PartDocuments_Seq]
    ON [Nexus].[PartDocuments]([PartID] ASC, [DocType] ASC, [Seq] ASC, [IsActive] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_PartDocuments_Part]
    ON [Nexus].[PartDocuments]([PartID] ASC, [DocType] ASC, [IsActive] ASC);
GO
CREATE TABLE [Nexus].[ScanDepartments] (
    [DepartmentID]   INT            IDENTITY (1, 1) NOT NULL,
    [DepartmentName] NVARCHAR (100) NOT NULL,
    [SortNo]         INT            NOT NULL,
    [UpdatedBy]      VARCHAR (20)   NULL,
    [UpdatedDate]    DATETIME       NOT NULL,
    CONSTRAINT [PK_ScanDepartments] PRIMARY KEY CLUSTERED ([DepartmentID] ASC),
    CONSTRAINT [UQ_ScanDepartments_Name] UNIQUE NONCLUSTERED ([DepartmentName] ASC)
);
GO
CREATE TABLE [Nexus].[PRLookups] (
    [FieldName]   VARCHAR (20)   NOT NULL,
    [LookupValue] NVARCHAR (200) NOT NULL,
    [UseCount]    INT            NOT NULL,
    [LastUsed]    DATETIME       NOT NULL,
    CONSTRAINT [PK_MST_PR_LOOKUP] PRIMARY KEY CLUSTERED ([FieldName] ASC, [LookupValue] ASC)
);
GO
CREATE TABLE [Nexus].[MinReportSigns] (
    [ReportID] INT            NOT NULL,
    [Slot]     TINYINT        NOT NULL,
    [UserID]   NVARCHAR (50)  NOT NULL,
    [UserName] NVARCHAR (200) NULL,
    [SignedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_MinReportSigns] PRIMARY KEY CLUSTERED ([ReportID] ASC, [Slot] ASC)
);
GO
CREATE TABLE [Nexus].[UserOrgOptions] (
    [OptionID]  INT            IDENTITY (1, 1) NOT NULL,
    [Kind]      VARCHAR (10)   NOT NULL,
    [Name]      NVARCHAR (100) NOT NULL,
    [ParentID]  INT            NULL,
    [SortNo]    INT            NOT NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    [UpdatedAt] DATETIME2 (0)  NOT NULL,
    CONSTRAINT [PK_UserOrgOptions] PRIMARY KEY CLUSTERED ([OptionID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_UserOrgOptions_Kind]
    ON [Nexus].[UserOrgOptions]([Kind] ASC, [ParentID] ASC, [SortNo] ASC);
GO
CREATE TABLE [Nexus].[PartStocks] (
    [StockID]     INT             NOT NULL,
    [PartID]      INT             NOT NULL,
    [Quantity]    DECIMAL (18, 3) NOT NULL,
    [MaxQuantity] DECIMAL (18, 3) NULL,
    [MinQuantity] DECIMAL (18, 3) NULL,
    [REMARK]      NVARCHAR (500)  NULL,
    [UpdatedDate] DATETIME        NOT NULL,
    [BoxQuantity] INT             NOT NULL,
    [IsShow]      BIT             NOT NULL,
    CONSTRAINT [PK_MST_PART_STOCK] PRIMARY KEY CLUSTERED ([StockID] ASC, [PartID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_MST_PART_STOCK_PT]
    ON [Nexus].[PartStocks]([PartID] ASC)
    INCLUDE([Quantity], [BoxQuantity]);
GO
CREATE TABLE [Nexus].[DeductMisses] (
    [MissID]        INT             IDENTITY (1, 1) NOT NULL,
    [TransactionID] INT             NULL,
    [StockID]       INT             NOT NULL,
    [SourceStockID] INT             NOT NULL,
    [PartID]        INT             NULL,
    [CoilNo]        NVARCHAR (60)   NULL,
    [MotherCoil]    NVARCHAR (60)   NULL,
    [LabelQty]      DECIMAL (18, 3) NOT NULL,
    [Deducted]      DECIMAL (18, 3) NOT NULL,
    [Reason]        VARCHAR (20)    NOT NULL,
    [Barcode]       NVARCHAR (300)  NULL,
    [UserID]        VARCHAR (20)    NULL,
    [ScanDate]      DATETIME        NOT NULL,
    [Status]        VARCHAR (20)    NOT NULL,
    [FormatID]      INT             NULL,
    [ActionBy]      VARCHAR (20)    NULL,
    [ActionDate]    DATETIME        NULL,
    CONSTRAINT [PK_DeductMisses] PRIMARY KEY CLUSTERED ([MissID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_DeductMisses_Date]
    ON [Nexus].[DeductMisses]([ScanDate] ASC)
    INCLUDE([TransactionID], [MotherCoil]);
GO
CREATE TABLE [Nexus].[PRHeaders] (
    [PRNumber]          VARCHAR (15)   NOT NULL,
    [PRDate]            DATE           NULL,
    [UserID]            VARCHAR (20)   NULL,
    [RequestDepartment] NVARCHAR (50)  NULL,
    [TargetDepartment]  NVARCHAR (50)  NULL,
    [Remark]            NVARCHAR (MAX) NULL,
    [Status]            NVARCHAR (20)  NULL,
    [ApprovedBy]        VARCHAR (20)   NULL,
    [ApprovedDate]      DATETIME       NULL,
    [IsExported]        CHAR (1)       NULL,
    [ExportRemark]      NVARCHAR (MAX) NULL,
    [ExportDate]        DATETIME       NULL,
    [CreatedAt]         DATETIME       NULL,
    [RequesterName]     NVARCHAR (100) NULL,
    [Source]            VARCHAR (20)   NULL,
    [ScanTransactionID] INT            NULL,
    [StockID]           INT            NULL,
    PRIMARY KEY CLUSTERED ([PRNumber] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PRHeaders_ScanTransactionID]
    ON [Nexus].[PRHeaders]([ScanTransactionID] ASC) WHERE ([ScanTransactionID] IS NOT NULL);
GO
CREATE NONCLUSTERED INDEX [IX_PRHeaders_Status_Date]
    ON [Nexus].[PRHeaders]([Status] ASC, [PRDate] ASC);
GO
CREATE TABLE [Nexus].[Coils] (
    [CoilID]       INT             IDENTITY (1, 1) NOT NULL,
    [CoilNo]       NVARCHAR (60)   NOT NULL,
    [MotherCoil]   NVARCHAR (60)   NULL,
    [PartID]       INT             NOT NULL,
    [StockID]      INT             NOT NULL,
    [WeightKG]     DECIMAL (18, 3) NOT NULL,
    [Status]       VARCHAR (10)    NOT NULL,
    [LabelDate]    NVARCHAR (30)   NULL,
    [ReceivedDate] DATETIME        NOT NULL,
    [ReceivedBy]   VARCHAR (20)    NULL,
    [OutDate]      DATETIME        NULL,
    [UpdatedDate]  DATETIME        NOT NULL,
    [Remark]       NVARCHAR (500)  NULL,
    [LabelName]    NVARCHAR (200)  NULL,
    CONSTRAINT [PK_Coils] PRIMARY KEY CLUSTERED ([CoilID] ASC),
    CONSTRAINT [UQ_Coils_CoilNo] UNIQUE NONCLUSTERED ([CoilNo] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Coils_Mother]
    ON [Nexus].[Coils]([MotherCoil] ASC, [StockID] ASC, [Status] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_Coils_Stock_Part]
    ON [Nexus].[Coils]([StockID] ASC, [PartID] ASC, [Status] ASC)
    INCLUDE([CoilNo], [MotherCoil], [WeightKG]);
GO
CREATE TABLE [Nexus].[BarcodeFormats] (
    [FormatID]           INT            IDENTITY (1, 1) NOT NULL,
    [FormatName]         NVARCHAR (50)  NOT NULL,
    [DELIMITER]          NVARCHAR (5)   NOT NULL,
    [CodePosition]       INT            NOT NULL,
    [AltCodePosition]    INT            NULL,
    [QuantityPosition]   INT            NULL,
    [MinFields]          INT            NOT NULL,
    [SampleText]         NVARCHAR (500) NULL,
    [IsActive]           BIT            NOT NULL,
    [CreatedBy]          VARCHAR (20)   NULL,
    [CreatedDate]        DATETIME       NOT NULL,
    [UpdatedBy]          VARCHAR (20)   NULL,
    [UpdatedDate]        DATETIME       NULL,
    [SourceStockID]      INT            NULL,
    [DelimiterMode]      VARCHAR (10)   NOT NULL,
    [TrimChars]          NVARCHAR (20)  NULL,
    [CodePrefix]         VARCHAR (10)   NOT NULL,
    [CodeCut]            INT            NULL,
    [MatchStart]         NVARCHAR (30)  NULL,
    [MatchEnd]           NVARCHAR (30)  NULL,
    [MatchBy]            VARCHAR (10)   NULL,
    [NameFields]         VARCHAR (40)   NULL,
    [CoilNoPosition]     INT            NULL,
    [MotherCoilPosition] INT            NULL,
    PRIMARY KEY CLUSTERED ([FormatID] ASC),
    CONSTRAINT [UQ_MST_BARCODE_FMT_NAME] UNIQUE NONCLUSTERED ([FormatName] ASC)
);
GO
CREATE TABLE [Nexus].[SupportThreads] (
    [ThreadID]    INT           IDENTITY (1, 1) NOT NULL,
    [UserID]      NVARCHAR (50) NOT NULL,
    [Topic]       NVARCHAR (20) NOT NULL,
    [Status]      NVARCHAR (10) NOT NULL,
    [LastSender]  NVARCHAR (10) NOT NULL,
    [CreatedAt]   DATETIME2 (0) NOT NULL,
    [UpdatedAt]   DATETIME2 (0) NOT NULL,
    [UserReadAt]  DATETIME2 (0) NULL,
    [AdminReadAt] DATETIME2 (0) NULL,
    [ClosedBy]    NVARCHAR (50) NULL,
    [ClosedAt]    DATETIME2 (0) NULL,
    CONSTRAINT [PK_SupportThreads] PRIMARY KEY CLUSTERED ([ThreadID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_SupportThreads_User]
    ON [Nexus].[SupportThreads]([UserID] ASC, [UpdatedAt] DESC);
GO
CREATE TABLE [Nexus].[Permissions] (
    [UserID]     VARCHAR (20) NOT NULL,
    [SystemID]   VARCHAR (30) NOT NULL,
    [CanView]    CHAR (1)     NULL,
    [CanAdd]     CHAR (1)     NULL,
    [CanEdit]    CHAR (1)     NULL,
    [CanDelete]  CHAR (1)     NULL,
    [CanApprove] CHAR (1)     NULL,
    CONSTRAINT [PK_PERM] PRIMARY KEY CLUSTERED ([UserID] ASC, [SystemID] ASC)
);
GO
CREATE TABLE [Nexus].[ScanQrRunning] (
    [StockID]     INT      NOT NULL,
    [RunDate]     DATE     NOT NULL,
    [LastNo]      INT      NOT NULL,
    [UpdatedDate] DATETIME NOT NULL,
    CONSTRAINT [PK_ScanQrRunning] PRIMARY KEY CLUSTERED ([StockID] ASC, [RunDate] ASC)
);
GO
CREATE TABLE [Nexus].[CoilMoves] (
    [MoveID]            INT             IDENTITY (1, 1) NOT NULL,
    [CoilID]            INT             NOT NULL,
    [Action]            VARCHAR (20)    NOT NULL,
    [ScanTransactionID] INT             NULL,
    [FromStockID]       INT             NULL,
    [FromPartID]        INT             NULL,
    [FromStatus]        VARCHAR (10)    NULL,
    [FromWeightKG]      DECIMAL (18, 3) NULL,
    [ToStockID]         INT             NULL,
    [ToPartID]          INT             NULL,
    [ToStatus]          VARCHAR (10)    NULL,
    [WeightKG]          DECIMAL (18, 3) NULL,
    [UserID]            VARCHAR (20)    NULL,
    [MoveDate]          DATETIME        NOT NULL,
    [Undone]            BIT             NOT NULL,
    [Layout]            NVARCHAR (120)  NULL,
    CONSTRAINT [PK_CoilMoves] PRIMARY KEY CLUSTERED ([MoveID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_CoilMoves_Tx]
    ON [Nexus].[CoilMoves]([ScanTransactionID] ASC);
GO
CREATE TABLE [Nexus].[SupportMessages] (
    [MessageID]    INT             IDENTITY (1, 1) NOT NULL,
    [ThreadID]     INT             NOT NULL,
    [SenderUserID] NVARCHAR (50)   NOT NULL,
    [IsAdmin]      BIT             NOT NULL,
    [Body]         NVARCHAR (2000) NOT NULL,
    [CreatedAt]    DATETIME2 (0)   NOT NULL,
    [EditedAt]     DATETIME2 (0)   NULL,
    [DeletedAt]    DATETIME2 (0)   NULL,
    [AttachName]   NVARCHAR (260)  NULL,
    [AttachPath]   NVARCHAR (400)  NULL,
    [AttachSize]   BIGINT          NULL,
    [AttachKind]   NVARCHAR (10)   NULL,
    CONSTRAINT [PK_SupportMessages] PRIMARY KEY CLUSTERED ([MessageID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_SupportMessages_Thread]
    ON [Nexus].[SupportMessages]([ThreadID] ASC, [MessageID] ASC);
GO
CREATE TABLE [Nexus].[LayoutTypes] (
    [TypeID]    INT           IDENTITY (1, 1) NOT NULL,
    [TypeName]  NVARCHAR (50) NOT NULL,
    [SortNo]    INT           NOT NULL,
    [CreatedBy] NVARCHAR (50) NULL,
    [CreatedAt] DATETIME      NOT NULL,
    CONSTRAINT [PK_LayoutTypes] PRIMARY KEY CLUSTERED ([TypeID] ASC),
    CONSTRAINT [UQ_LayoutTypes_Name] UNIQUE NONCLUSTERED ([TypeName] ASC)
);
GO
CREATE TABLE [Nexus].[Stocks] (
    [StockID]           INT             IDENTITY (1, 1) NOT NULL,
    [StockCode]         VARCHAR (30)    NOT NULL,
    [StockName]         NVARCHAR (100)  NOT NULL,
    [Unit]              VARCHAR (10)    NOT NULL,
    [IsMain]            BIT             NOT NULL,
    [UseMaxMin]         BIT             NOT NULL,
    [ShowColImage]      BIT             NOT NULL,
    [ShowColCode]       BIT             NOT NULL,
    [ShowColName]       BIT             NOT NULL,
    [ShowColQuantity]   BIT             NOT NULL,
    [ShowColRemark]     BIT             NOT NULL,
    [InPickList]        BIT             NOT NULL,
    [InSupplier]        BIT             NOT NULL,
    [InSystemQR]        BIT             NOT NULL,
    [InExcel]           BIT             NOT NULL,
    [OutPickList]       BIT             NOT NULL,
    [OutSupplier]       BIT             NOT NULL,
    [OutSystemQR]       BIT             NOT NULL,
    [SortNo]            INT             NOT NULL,
    [CreatedBy]         VARCHAR (20)    NULL,
    [CreatedDate]       DATETIME        NOT NULL,
    [UpdatedBy]         VARCHAR (20)    NULL,
    [UpdatedDate]       DATETIME        NULL,
    [GroupBy]           VARCHAR (10)    NOT NULL,
    [MaxMinBasis]       VARCHAR (5)     NOT NULL,
    [ShowColCustomer]   BIT             NOT NULL,
    [ShowColPartA]      BIT             NOT NULL,
    [ShowColPartNumber] BIT             NOT NULL,
    [ShowColStockBox]   BIT             NOT NULL,
    [ShowColStockPcs]   BIT             NOT NULL,
    [AutoPR]            BIT             NOT NULL,
    [ShowColNo]         BIT             NOT NULL,
    [ShowColModel]      BIT             NOT NULL,
    [OutExcel]          BIT             NOT NULL,
    [ScanDisplayField]  NVARCHAR (40)   NULL,
    [AllowDecimal]      BIT             NOT NULL,
    [LiveSource]        NVARCHAR (30)   NULL,
    [CountCoil]         BIT             NOT NULL,
    [ColumnOrder]       NVARCHAR (300)  NULL,
    [ShowCoilRows]      BIT             NULL,
    [CoilRowColumns]    NVARCHAR (200)  NULL,
    [MaxMinDecimal]     BIT             NULL,
    [CardStyle]         NVARCHAR (10)   NULL,
    [ShowColPartB]      BIT             NOT NULL,
    [PRExportPath]      NVARCHAR (400)  NULL,
    [PRExcelMap]        NVARCHAR (2000) NULL,
    [PRExcelStartRow]   INT             NULL,
    [NotSetButton]      BIT             NOT NULL,
    [StockType]         NVARCHAR (20)   NULL,
    [InSupplierImport]  BIT             NOT NULL,
    [ShowManageStock]   BIT             NOT NULL,
    [PentaPicking]      BIT             NOT NULL,
    [CountUnit]         NVARCHAR (10)   NULL,
    [StockGroup]        NVARCHAR (30)   NULL,
    [SharePartsFrom]    NVARCHAR (200)  NULL,
    [FlowTo]            NVARCHAR (50)   NULL,
    [ManageMenus]       NVARCHAR (100)  NULL,
    PRIMARY KEY CLUSTERED ([StockID] ASC),
    CONSTRAINT [UQ_MST_STOCK_CODE] UNIQUE NONCLUSTERED ([StockCode] ASC)
);
GO
CREATE TABLE [Nexus].[PartFieldUnits] (
    [UnitID]    INT           IDENTITY (1, 1) NOT NULL,
    [Unit]      NVARCHAR (20) NOT NULL,
    [GroupName] NVARCHAR (30) NOT NULL,
    [SortNo]    INT           NOT NULL,
    [CreatedAt] DATETIME2 (0) NOT NULL,
    [CreatedBy] NVARCHAR (50) NULL,
    CONSTRAINT [PK_PartFieldUnits] PRIMARY KEY CLUSTERED ([UnitID] ASC),
    CONSTRAINT [UQ_PartFieldUnits_Unit] UNIQUE NONCLUSTERED ([Unit] ASC)
);
GO
CREATE TABLE [Nexus].[MaxMinStockSettings] (
    [StockID]     INT          NOT NULL,
    [FormulaID]   INT          NULL,
    [AutoCalc]    BIT          NOT NULL,
    [LastCalc]    DATETIME     NULL,
    [UpdatedBy]   VARCHAR (20) NULL,
    [UpdatedDate] DATETIME     NULL,
    CONSTRAINT [PK_MST_CALC_STOCK] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [Nexus].[Users] (
    [UserID]        VARCHAR (20)   NOT NULL,
    [Password]      VARCHAR (255)  NULL,
    [FullName]      NVARCHAR (100) NULL,
    [Position]      NVARCHAR (50)  NULL,
    [Department]    NVARCHAR (50)  NULL,
    [UserLevel]     INT            NULL,
    [IsOnline]      BIT            NULL,
    [IsLocked]      BIT            NULL,
    [LastSession]   VARCHAR (50)   NULL,
    [LastLogin]     DATETIME       NULL,
    [IsMasterAdmin] BIT            NULL,
    [Section]       NVARCHAR (100) NULL,
    [Division]      NVARCHAR (100) NULL,
    [StatusText]    AS             (CASE WHEN [IsOnline] = (1) THEN 'Online' ELSE 'Offline' END),
    [LastSeenAt]    DATETIME2 (0)  NULL,
    [PasswordHash]  NVARCHAR (200) NULL,
    PRIMARY KEY CLUSTERED ([UserID] ASC)
);
GO
CREATE TABLE [Nexus].[PRDetails] (
    [PRDetailID]      INT            IDENTITY (1, 1) NOT NULL,
    [PRNumber]        VARCHAR (15)   NULL,
    [Description]     NVARCHAR (200) NULL,
    [RequestQuantity] INT            NULL,
    [Unit]            NVARCHAR (20)  NULL,
    [PartID]          INT            NULL,
    PRIMARY KEY CLUSTERED ([PRDetailID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PRDetails_PRNumber]
    ON [Nexus].[PRDetails]([PRNumber] ASC);
GO
CREATE TABLE [Nexus].[UserSettings] (
    [UserID]       VARCHAR (20)   NOT NULL,
    [SettingKey]   VARCHAR (60)   NOT NULL,
    [SettingValue] NVARCHAR (400) NULL,
    [UpdatedDate]  DATETIME       NOT NULL,
    CONSTRAINT [PK_UserSettings] PRIMARY KEY CLUSTERED ([UserID] ASC, [SettingKey] ASC)
);
GO
CREATE TABLE [Nexus].[CoilManageLog] (
    [LogID]        INT             IDENTITY (1, 1) NOT NULL,
    [LogDate]      DATETIME        NOT NULL,
    [StockID]      INT             NOT NULL,
    [StockCode]    VARCHAR (50)    NULL,
    [PartID]       INT             NULL,
    [PartCode]     NVARCHAR (100)  NULL,
    [CoilID]       INT             NULL,
    [CoilNo]       NVARCHAR (100)  NULL,
    [MotherCoil]   NVARCHAR (100)  NULL,
    [Action]       VARCHAR (20)    NOT NULL,
    [Mode]         VARCHAR (20)    NULL,
    [WeightBefore] DECIMAL (18, 3) NULL,
    [WeightAfter]  DECIMAL (18, 3) NULL,
    [SourceCode]   VARCHAR (50)    NULL,
    [SourceQty]    DECIMAL (18, 3) NULL,
    [Detail]       NVARCHAR (1000) NULL,
    [Reason]       NVARCHAR (500)  NULL,
    [UserID]       VARCHAR (20)    NULL,
    CONSTRAINT [PK_CoilManageLog] PRIMARY KEY CLUSTERED ([LogID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_CoilManageLog_Stock_Date]
    ON [Nexus].[CoilManageLog]([StockID] ASC, [LogDate] DESC)
    INCLUDE([Action]);
GO
CREATE TABLE [Nexus].[StockDeleteLogs] (
    [DeleteID]      INT             IDENTITY (1, 1) NOT NULL,
    [StockID]       INT             NOT NULL,
    [StockCode]     VARCHAR (30)    NOT NULL,
    [StockName]     NVARCHAR (100)  NOT NULL,
    [ItemCount]     INT             NOT NULL,
    [TotalQuantity] DECIMAL (18, 3) NOT NULL,
    [REASON]        NVARCHAR (500)  NOT NULL,
    [UserID]        VARCHAR (20)    NOT NULL,
    [DeletedDate]   DATETIME        NOT NULL,
    PRIMARY KEY CLUSTERED ([DeleteID] ASC)
);
GO
CREATE TABLE [Nexus].[ChatReactions] (
    [Kind]      NVARCHAR (10) NOT NULL,
    [MessageID] INT           NOT NULL,
    [UserID]    VARCHAR (20)  NOT NULL,
    [Emoji]     NVARCHAR (16) NOT NULL,
    [CreatedAt] DATETIME2 (0) NOT NULL,
    CONSTRAINT [PK_ChatReactions] PRIMARY KEY CLUSTERED ([Kind] ASC, [MessageID] ASC, [UserID] ASC)
);
GO
CREATE TABLE [Nexus].[MaxMinFormulas] (
    [FormulaID]       INT           IDENTITY (1, 1) NOT NULL,
    [FormulaName]     NVARCHAR (50) NOT NULL,
    [QuantitySource]  VARCHAR (10)  NOT NULL,
    [RoundMode]       VARCHAR (10)  NOT NULL,
    [DefaultMaxDays]  INT           NOT NULL,
    [DefaultMinDays]  INT           NOT NULL,
    [DefaultWorkdays] INT           NOT NULL,
    [IsDefault]       BIT           NOT NULL,
    [UpdatedBy]       VARCHAR (20)  NULL,
    [UpdatedDate]     DATETIME      NULL,
    CONSTRAINT [PK_MST_CALC_FORMULA_ID] PRIMARY KEY CLUSTERED ([FormulaID] ASC),
    CONSTRAINT [UQ_CALC_FORMULA_NAME] UNIQUE NONCLUSTERED ([FormulaName] ASC)
);
GO
CREATE TABLE [Nexus].[AdminContacts] (
    [ContactID]   INT            IDENTITY (1, 1) NOT NULL,
    [FullName]    NVARCHAR (100) NOT NULL,
    [Phone]       VARCHAR (30)   NOT NULL,
    [Nickname]    NVARCHAR (50)  NULL,
    [SortNo]      INT            NOT NULL,
    [UpdatedBy]   VARCHAR (20)   NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    CONSTRAINT [PK_AdminContacts] PRIMARY KEY CLUSTERED ([ContactID] ASC)
);
GO
CREATE TABLE [Nexus].[LayoutLocations] (
    [LocID]     INT           IDENTITY (1, 1) NOT NULL,
    [TypeID]    INT           NOT NULL,
    [LocName]   NVARCHAR (50) NOT NULL,
    [SortNo]    INT           NOT NULL,
    [CreatedBy] NVARCHAR (50) NULL,
    [CreatedAt] DATETIME      NOT NULL,
    CONSTRAINT [PK_LayoutLocations] PRIMARY KEY CLUSTERED ([LocID] ASC),
    CONSTRAINT [UQ_LayoutLocations_Name] UNIQUE NONCLUSTERED ([TypeID] ASC, [LocName] ASC)
);
GO
CREATE TABLE [Nexus].[LayoutSettings] (
    [Id]          INT           NOT NULL,
    [QrFields]    VARCHAR (20)  NOT NULL,
    [QrSep]       NVARCHAR (5)  NOT NULL,
    [UpdatedBy]   NVARCHAR (50) NULL,
    [UpdatedDate] DATETIME      NOT NULL,
    CONSTRAINT [PK_LayoutSettings] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE TABLE [Nexus].[UserScanStocks] (
    [UserID]        VARCHAR (20) NOT NULL,
    [StockID]       INT          NOT NULL,
    [IsPriority]    BIT          NOT NULL,
    [UpdatedBy]     VARCHAR (20) NULL,
    [UpdatedDate]   DATETIME     NOT NULL,
    [ShowDeduct]    BIT          NOT NULL,
    [AskEmployee]   BIT          NOT NULL,
    [AskDepartment] BIT          NOT NULL,
    [QrDateFmt]     VARCHAR (10) NULL,
    [QrRefField]    VARCHAR (20) NULL,
    [QrRunStart]    VARCHAR (10) NULL,
    [AskLayout]     BIT          NOT NULL,
    CONSTRAINT [PK_UserScanStocks] PRIMARY KEY CLUSTERED ([UserID] ASC, [StockID] ASC)
);
GO
CREATE TABLE [Nexus].[StockImports] (
    [ImportID]     INT              IDENTITY (1, 1) NOT NULL,
    [BatchID]      UNIQUEIDENTIFIER NOT NULL,
    [StockID]      INT              NOT NULL,
    [PartID]       INT              NOT NULL,
    [PartCode]     VARCHAR (50)     NOT NULL,
    [Quantity]     DECIMAL (18, 3)  NOT NULL,
    [BalanceAfter] DECIMAL (18, 3)  NOT NULL,
    [FileName]     NVARCHAR (260)   NULL,
    [UserID]       VARCHAR (20)     NOT NULL,
    [ImportDate]   DATETIME         NOT NULL,
    PRIMARY KEY CLUSTERED ([ImportID] ASC)
);
GO
CREATE TABLE [Nexus].[StockTransfers] (
    [TransferID]        INT             IDENTITY (1, 1) NOT NULL,
    [FromStockID]       INT             NOT NULL,
    [FromStockCode]     VARCHAR (30)    NOT NULL,
    [ToStockID]         INT             NOT NULL,
    [ToStockCode]       VARCHAR (30)    NOT NULL,
    [PartID]            INT             NOT NULL,
    [PartCode]          VARCHAR (50)    NOT NULL,
    [Quantity]          DECIMAL (18, 3) NOT NULL,
    [TransferMode]      VARCHAR (10)    NOT NULL,
    [FromBalanceAfter]  DECIMAL (18, 3) NOT NULL,
    [ToBalanceAfter]    DECIMAL (18, 3) NOT NULL,
    [UserID]            VARCHAR (20)    NOT NULL,
    [TransferDate]      DATETIME        NOT NULL,
    [SourcePartID]      INT             NULL,
    [ScanTransactionID] INT             NULL,
    PRIMARY KEY CLUSTERED ([TransferID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_TRN_TRANSFER_DATE]
    ON [Nexus].[StockTransfers]([TransferDate] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_StockTransfers_ScanTx]
    ON [Nexus].[StockTransfers]([ScanTransactionID] ASC)
    INCLUDE([Quantity], [FromStockID], [TransferDate]);
GO
CREATE TABLE [Nexus].[MinReportStocks] (
    [StockID]     INT            NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    [AlertUsers]  NVARCHAR (MAX) NULL,
    CONSTRAINT [PK_MinReportStocks] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [Nexus].[MinReportFlow] (
    [StockID]     INT             NOT NULL,
    [Slot]        TINYINT         NOT NULL,
    [Mode]        VARCHAR (10)    NOT NULL,
    [Users]       NVARCHAR (2000) NULL,
    [UpdatedBy]   NVARCHAR (50)   NULL,
    [UpdatedDate] DATETIME        NOT NULL,
    CONSTRAINT [PK_MinReportFlow] PRIMARY KEY CLUSTERED ([StockID] ASC, [Slot] ASC)
);
GO
CREATE TABLE [Nexus].[ProductControlSettings] (
    [StockID]       INT            NOT NULL,
    [ColumnOrder]   NVARCHAR (400) NULL,
    [GroupBy]       VARCHAR (20)   NULL,
    [QrContent]     VARCHAR (20)   NULL,
    [UpdatedBy]     VARCHAR (20)   NULL,
    [UpdatedDate]   DATETIME       NOT NULL,
    [QrFields]      VARCHAR (300)  NULL,
    [QrLabel]       VARCHAR (300)  NULL,
    [FormFields]    VARCHAR (400)  NULL,
    [QrSep]         NVARCHAR (5)   NULL,
    [PantaQrFields] NVARCHAR (400) NULL,
    [PantaQrSep]    NVARCHAR (5)   NULL,
    CONSTRAINT [PK_ProductControlSettings] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [Nexus].[MinReasonGroups] (
    [GroupID]     INT            IDENTITY (1, 1) NOT NULL,
    [GroupName]   NVARCHAR (60)  NOT NULL,
    [StockIDs]    NVARCHAR (400) NULL,
    [SortNo]      INT            NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    CONSTRAINT [PK_MinReasonGroups] PRIMARY KEY CLUSTERED ([GroupID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MinReasonGroups_Name]
    ON [Nexus].[MinReasonGroups]([GroupName] ASC);
GO
CREATE TABLE [Nexus].[MinWatchDays] (
    [WatchID]   INT             NOT NULL,
    [Day]       DATE            NOT NULL,
    [FirstQty]  DECIMAL (18, 3) NULL,
    [LastQty]   DECIMAL (18, 3) NULL,
    [MinQty]    DECIMAL (18, 3) NULL,
    [MaxQty]    DECIMAL (18, 3) NULL,
    [Moves]     INT             NOT NULL,
    [UpdatedAt] DATETIME        NOT NULL,
    CONSTRAINT [PK_MinWatchDays] PRIMARY KEY CLUSTERED ([WatchID] ASC, [Day] ASC)
);
GO
CREATE TABLE [Nexus].[PickListPrintLogs] (
    [PrintID]         INT             IDENTITY (1, 1) NOT NULL,
    [TicketNo]        VARCHAR (20)    NOT NULL,
    [ItemNo]          INT             NOT NULL,
    [Warehouse]       VARCHAR (10)    NULL,
    [LotNo]           VARCHAR (30)    NULL,
    [MaterialCode]    VARCHAR (30)    NOT NULL,
    [WorkOrder]       VARCHAR (30)    NULL,
    [TicketDate]      DATE            NULL,
    [JobName]         NVARCHAR (200)  NULL,
    [Quantity]        DECIMAL (18, 2) NOT NULL,
    [PrintedBy]       VARCHAR (50)    NOT NULL,
    [PrintedDate]     DATETIME        NOT NULL,
    [LabelRef]        VARCHAR (50)    NULL,
    [PrintCount]      INT             NOT NULL,
    [LastPrintedBy]   VARCHAR (50)    NULL,
    [LastPrintedDate] DATETIME        NULL,
    PRIMARY KEY CLUSTERED ([PrintID] ASC),
    CONSTRAINT [UQ_PackingPrintLog] UNIQUE NONCLUSTERED ([TicketNo] ASC, [ItemNo] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PackingPrintLog_Ticket]
    ON [Nexus].[PickListPrintLogs]([TicketNo] ASC);
GO
CREATE TABLE [Nexus].[BugLogs] (
    [BugID]      BIGINT          IDENTITY (1, 1) NOT NULL,
    [Source]     VARCHAR (10)    NOT NULL,
    [Severity]   VARCHAR (10)    NOT NULL,
    [Message]    NVARCHAR (1000) NOT NULL,
    [Detail]     NVARCHAR (MAX)  NULL,
    [Path]       NVARCHAR (400)  NULL,
    [Method]     VARCHAR (10)    NULL,
    [StatusCode] INT             NULL,
    [UserID]     NVARCHAR (50)   NULL,
    [Client]     NVARCHAR (200)  NULL,
    [Hash]       VARCHAR (40)    NOT NULL,
    [Hits]       INT             NOT NULL,
    [FirstAt]    DATETIME2 (0)   NOT NULL,
    [LastAt]     DATETIME2 (0)   NOT NULL,
    [IsRead]     BIT             NOT NULL,
    CONSTRAINT [PK_BugLogs] PRIMARY KEY CLUSTERED ([BugID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_BugLogs_LastAt]
    ON [Nexus].[BugLogs]([LastAt] DESC)
    INCLUDE([IsRead]);
GO
CREATE NONCLUSTERED INDEX [IX_BugLogs_Hash]
    ON [Nexus].[BugLogs]([Hash] ASC, [LastAt] DESC);
GO
CREATE TABLE [Nexus].[MaxMinPartConfigs] (
    [ConfigID]     INT            IDENTITY (1, 1) NOT NULL,
    [CustomerCode] NVARCHAR (100) NOT NULL,
    [PartID]       INT            NOT NULL,
    [PartACode]    NVARCHAR (100) NOT NULL,
    [MinDays]      INT            NULL,
    [MaxDays]      INT            NULL,
    [UpdatedBy]    VARCHAR (20)   NULL,
    [UpdatedDate]  DATETIME       NULL,
    [StockID]      INT            NULL,
    PRIMARY KEY CLUSTERED ([ConfigID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_CALC_CONFIG_STK_PT]
    ON [Nexus].[MaxMinPartConfigs]([StockID] ASC, [PartID] ASC);
GO
CREATE TABLE [Nexus].[ScanRpaLayouts] (
    [StockID]       INT            NOT NULL,
    [ExportPath]    NVARCHAR (500) NULL,
    [ExcelMap]      NVARCHAR (MAX) NULL,
    [StartRow]      INT            NOT NULL,
    [WriteMode]     VARCHAR (10)   NOT NULL,
    [TemplateSheet] NVARCHAR (100) NULL,
    [SheetName]     NVARCHAR (100) NULL,
    [DateMode]      VARCHAR (10)   NOT NULL,
    [TxTypes]       VARCHAR (50)   NULL,
    [UpdatedBy]     VARCHAR (20)   NULL,
    [UpdatedDate]   DATETIME       NOT NULL,
    CONSTRAINT [PK_ScanRpaLayouts] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [Nexus].[ScanAdjustments] (
    [AdjustID]        INT             IDENTITY (1, 1) NOT NULL,
    [TransactionID]   INT             NOT NULL,
    [Action]          VARCHAR (20)    NOT NULL,
    [TransactionType] VARCHAR (20)    NULL,
    [StockID]         INT             NULL,
    [PartID]          INT             NULL,
    [OldQuantity]     DECIMAL (18, 3) NULL,
    [NewQuantity]     DECIMAL (18, 3) NULL,
    [StockChange]     DECIMAL (18, 3) NULL,
    [BalanceAfter]    DECIMAL (18, 3) NULL,
    [REASON]          NVARCHAR (500)  NOT NULL,
    [UserID]          VARCHAR (20)    NULL,
    [AdjustDate]      DATETIME        NOT NULL,
    CONSTRAINT [PK_TRN_SCAN_ADJ] PRIMARY KEY CLUSTERED ([AdjustID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_ScanAdjustments_Date]
    ON [Nexus].[ScanAdjustments]([AdjustDate] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_TRN_SCAN_ADJ_TX]
    ON [Nexus].[ScanAdjustments]([TransactionID] ASC);
GO
CREATE TABLE [Nexus].[ScanTransactions] (
    [TransactionID]   INT             IDENTITY (1, 1) NOT NULL,
    [UserID]          VARCHAR (20)    NULL,
    [PartID]          INT             NULL,
    [PartACode]       NVARCHAR (100)  NULL,
    [ReferenceNo]     VARCHAR (200)   NULL,
    [Quantity]        DECIMAL (18, 3) NULL,
    [TransactionType] VARCHAR (20)    NULL,
    [BalanceAfter]    DECIMAL (18, 3) NULL,
    [TransactionDate] DATETIME        NULL,
    [StockID]         INT             NULL,
    [BoxChange]       INT             NULL,
    [IsCancelled]     BIT             NOT NULL,
    [AdjustNote]      NVARCHAR (300)  NULL,
    [EmployeeID]      NVARCHAR (30)   NULL,
    [Department]      NVARCHAR (100)  NULL,
    [Layout]          NVARCHAR (120)  NULL,
    PRIMARY KEY CLUSTERED ([TransactionID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_ScanTransactions_Stock_Date]
    ON [Nexus].[ScanTransactions]([StockID] ASC, [TransactionDate] ASC)
    INCLUDE([PartID], [PartACode], [Quantity], [TransactionType], [IsCancelled]);
GO
CREATE NONCLUSTERED INDEX [IX_TRN_SCAN_PT]
    ON [Nexus].[ScanTransactions]([PartID] ASC, [TransactionDate] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_TRN_SCAN_TX_DATE]
    ON [Nexus].[ScanTransactions]([TransactionDate] ASC)
    INCLUDE([PartID], [StockID], [TransactionType], [Quantity], [UserID]);
GO
CREATE TABLE [Nexus].[Parts] (
    [PartID]         INT             IDENTITY (1, 1) NOT NULL,
    [PartCode]       VARCHAR (50)    NOT NULL,
    [Supplier]       NVARCHAR (MAX)  NULL,
    [Category]       NVARCHAR (50)   NULL,
    [Description]    NVARCHAR (200)  NULL,
    [Bin]            NVARCHAR (50)   NULL,
    [PackSize]       INT             NULL,
    [MaxQuantity]    DECIMAL (18, 3) NULL,
    [MinQuantity]    DECIMAL (18, 3) NULL,
    [StockQuantity]  DECIMAL (18, 3) NULL,
    [Remark]         NVARCHAR (MAX)  NULL,
    [Status]         INT             NULL,
    [QRCode]         VARCHAR (MAX)   NULL,
    [IsActive]       BIT             NULL,
    [IsShowInMaster] BIT             NULL,
    [ImageFileName]  NVARCHAR (MAX)  NULL,
    [Customer]       NVARCHAR (100)  NULL,
    [PartA]          NVARCHAR (100)  NULL,
    [PartNumber]     NVARCHAR (100)  NULL,
    [Model]          NVARCHAR (100)  NULL,
    [CoilQuantity]   INT             NOT NULL,
    [PartB]          NVARCHAR (100)  NULL,
    [WeightKG]       DECIMAL (18, 3) NULL,
    [MainHidden]     BIT             NOT NULL,
    [SteelForm]      CHAR (1)        NULL,
    [Unit]           NVARCHAR (20)   NULL,
    [Stroke]         INT             NULL,
    [StrokePcs]      INT             NULL,
    PRIMARY KEY CLUSTERED ([PartID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_Parts_Active_Show]
    ON [Nexus].[Parts]([IsActive] ASC, [IsShowInMaster] ASC)
    INCLUDE([PartCode], [PartA], [Customer], [Category], [Supplier], [PackSize], [MaxQuantity], [MinQuantity], [StockQuantity], [CoilQuantity]);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MST_PART_CODE_PARTA]
    ON [Nexus].[Parts]([PartCode] ASC, [PartA] ASC, [PartB] ASC);
GO
CREATE TABLE [Nexus].[SystemLogs] (
    [LogID]        INT            IDENTITY (1, 1) NOT NULL,
    [UserID]       VARCHAR (20)   NULL,
    [ActionType]   NVARCHAR (50)  NULL,
    [Description]  NVARCHAR (MAX) NULL,
    [Reference]    VARCHAR (100)  NULL,
    [LogDate]      DATETIME       NULL,
    [ComputerName] NVARCHAR (100) NULL,
    PRIMARY KEY CLUSTERED ([LogID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_SystemLogs_User_Date]
    ON [Nexus].[SystemLogs]([UserID] ASC, [LogDate] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_SYS_LOGS_DATE]
    ON [Nexus].[SystemLogs]([LogDate] ASC)
    INCLUDE([UserID], [ActionType]);
GO
CREATE NONCLUSTERED INDEX [IX_SystemLogs_Action_Date]
    ON [Nexus].[SystemLogs]([ActionType] ASC, [LogDate] ASC);
GO
CREATE TABLE [Nexus].[PartFieldTypes] (
    [TypeID]    INT           IDENTITY (1, 1) NOT NULL,
    [Name]      NVARCHAR (40) NOT NULL,
    [BaseType]  VARCHAR (10)  NOT NULL,
    [Unit]      NVARCHAR (20) NULL,
    [SortNo]    INT           NOT NULL,
    [CreatedAt] DATETIME2 (0) NOT NULL,
    [CreatedBy] NVARCHAR (50) NULL,
    CONSTRAINT [PK_PartFieldTypes] PRIMARY KEY CLUSTERED ([TypeID] ASC),
    CONSTRAINT [UQ_PartFieldTypes_Name] UNIQUE NONCLUSTERED ([Name] ASC)
);
GO
CREATE TABLE [Nexus].[ForecastOrderImports] (
    [ImportID]         INT              IDENTITY (1, 1) NOT NULL,
    [CustomerCode]     NVARCHAR (100)   NULL,
    [PartACode]        NVARCHAR (100)   NULL,
    [ForecastQuantity] DECIMAL (18, 2)  NULL,
    [OrderQuantity]    DECIMAL (18, 2)  NULL,
    [WorkDays]         INT              NULL,
    [TargetDate]       DATE             NULL,
    [RunGuid]          UNIQUEIDENTIFIER NULL,
    [CreatedAt]        DATETIME         NULL,
    [DeliveryQuantity] DECIMAL (18, 2)  NULL,
    [CreatedBy]        VARCHAR (20)     NULL,
    PRIMARY KEY CLUSTERED ([ImportID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_STAGE_CUST_DATE]
    ON [Nexus].[ForecastOrderImports]([CustomerCode] ASC, [TargetDate] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_ForecastOrderImports_Date]
    ON [Nexus].[ForecastOrderImports]([TargetDate] ASC)
    INCLUDE([CustomerCode], [PartACode], [ForecastQuantity], [OrderQuantity], [DeliveryQuantity]);
GO
CREATE TABLE [Nexus].[UserScanDisplays] (
    [UserID]       VARCHAR (20)   NOT NULL,
    [StockID]      INT            NOT NULL,
    [DisplayField] NVARCHAR (100) NOT NULL,
    [UpdatedDate]  DATETIME       NOT NULL,
    CONSTRAINT [PK_UserScanDisplays] PRIMARY KEY CLUSTERED ([UserID] ASC, [StockID] ASC)
);
GO
CREATE TABLE [Nexus].[ForecastSummary] (
    [SheetKey]   NVARCHAR (10)   NOT NULL,
    [Customer]   NVARCHAR (100)  NOT NULL,
    [MonthStart] DATE            NOT NULL,
    [Forecast]   DECIMAL (18, 2) NOT NULL,
    [Order]      DECIMAL (18, 2) NOT NULL,
    [Delivery]   DECIMAL (18, 2) NOT NULL,
    [UpdatedBy]  NVARCHAR (20)   NULL,
    [UpdatedAt]  DATETIME        NOT NULL,
    CONSTRAINT [PK_ForecastSummary] PRIMARY KEY CLUSTERED ([SheetKey] ASC, [Customer] ASC, [MonthStart] ASC)
);
GO
CREATE TABLE [Nexus].[ChatMessages] (
    [MessageID]     INT             IDENTITY (1, 1) NOT NULL,
    [FromUserID]    VARCHAR (20)    NOT NULL,
    [ToUserID]      VARCHAR (20)    NOT NULL,
    [Body]          NVARCHAR (2000) NOT NULL,
    [CreatedAt]     DATETIME2 (0)   NOT NULL,
    [ReadAt]        DATETIME2 (0)   NULL,
    [EditedAt]      DATETIME2 (0)   NULL,
    [DeletedAt]     DATETIME2 (0)   NULL,
    [HiddenForFrom] BIT             NOT NULL,
    [HiddenForTo]   BIT             NOT NULL,
    [AttachName]    NVARCHAR (260)  NULL,
    [AttachPath]    NVARCHAR (400)  NULL,
    [AttachSize]    BIGINT          NULL,
    [AttachKind]    NVARCHAR (10)   NULL,
    CONSTRAINT [PK_ChatMessages] PRIMARY KEY CLUSTERED ([MessageID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_ChatMessages_From]
    ON [Nexus].[ChatMessages]([FromUserID] ASC, [ToUserID] ASC, [MessageID] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_ChatMessages_To]
    ON [Nexus].[ChatMessages]([ToUserID] ASC, [ReadAt] ASC, [MessageID] ASC);
GO
CREATE TABLE [Nexus].[PartFieldDefs] (
    [FieldID]   INT           IDENTITY (1, 1) NOT NULL,
    [StockID]   INT           NOT NULL,
    [Label]     NVARCHAR (60) NOT NULL,
    [DataType]  VARCHAR (10)  NOT NULL,
    [SortNo]    INT           NOT NULL,
    [CreatedAt] DATETIME2 (0) NOT NULL,
    [CreatedBy] NVARCHAR (50) NULL,
    [UpdatedAt] DATETIME2 (0) NULL,
    [UpdatedBy] NVARCHAR (50) NULL,
    [Unit]      NVARCHAR (20) NULL,
    [Suggest]   BIT           NOT NULL,
    [AutoFrom]  VARCHAR (20)  NULL,
    CONSTRAINT [PK_PartFieldDefs] PRIMARY KEY CLUSTERED ([FieldID] ASC),
    CONSTRAINT [UQ_PartFieldDefs_Label] UNIQUE NONCLUSTERED ([StockID] ASC, [Label] ASC)
);
GO
CREATE TABLE [Nexus].[PartFieldValues] (
    [FieldID]   INT            NOT NULL,
    [PartID]    INT            NOT NULL,
    [Value]     NVARCHAR (400) NOT NULL,
    [UpdatedAt] DATETIME2 (0)  NOT NULL,
    [UpdatedBy] NVARCHAR (50)  NULL,
    CONSTRAINT [PK_PartFieldValues] PRIMARY KEY CLUSTERED ([FieldID] ASC, [PartID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PartFieldValues_Part]
    ON [Nexus].[PartFieldValues]([PartID] ASC)
    INCLUDE([Value]);
GO
CREATE TABLE [Nexus].[MinReportDisplay] (
    [StockID]     INT            NOT NULL,
    [Line1]       NVARCHAR (300) NOT NULL,
    [Line2]       NVARCHAR (300) NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedDate] DATETIME       NOT NULL,
    CONSTRAINT [PK_MinReportDisplay] PRIMARY KEY CLUSTERED ([StockID] ASC)
);
GO
CREATE TABLE [Nexus].[MinWatch] (
    [WatchID]     INT             IDENTITY (1, 1) NOT NULL,
    [StockID]     INT             NOT NULL,
    [PartID]      INT             NOT NULL,
    [PartCode]    NVARCHAR (100)  NULL,
    [PartName]    NVARCHAR (300)  NULL,
    [BelowSince]  DATETIME        NOT NULL,
    [LastSeen]    DATETIME        NOT NULL,
    [ResolvedAt]  DATETIME        NULL,
    [Qty]         DECIMAL (18, 3) NULL,
    [StockBox]    NVARCHAR (50)   NULL,
    [MinQty]      DECIMAL (18, 3) NULL,
    [MaxQty]      DECIMAL (18, 3) NULL,
    [ReportID]    INT             NULL,
    [Source]      VARCHAR (10)    NOT NULL,
    [ResolvedQty] DECIMAL (18, 3) NULL,
    [LastMoveAt]  DATETIME        NULL,
    CONSTRAINT [PK_MinWatch] PRIMARY KEY CLUSTERED ([WatchID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MinWatch_Open]
    ON [Nexus].[MinWatch]([StockID] ASC, [PartID] ASC) WHERE ([ResolvedAt] IS NULL);
GO
CREATE NONCLUSTERED INDEX [IX_MinWatch_Stock]
    ON [Nexus].[MinWatch]([StockID] ASC, [BelowSince] ASC);
GO
CREATE TABLE [Nexus].[DepartmentUsers] (
    [UserID]         VARCHAR (20)   NOT NULL,
    [DepartmentName] NVARCHAR (200) NOT NULL,
    [UpdatedBy]      VARCHAR (20)   NULL,
    [UpdatedDate]    DATETIME       NOT NULL,
    CONSTRAINT [PK_DepartmentUsers] PRIMARY KEY CLUSTERED ([UserID] ASC)
);
GO
CREATE TABLE [Nexus].[EmployeeCards] (
    [UserID]    NVARCHAR (50) NOT NULL,
    [Version]   INT           NOT NULL,
    [IssuedBy]  NVARCHAR (50) NULL,
    [IssuedAt]  DATETIME      NOT NULL,
    [RevokedAt] DATETIME      NULL,
    CONSTRAINT [PK_EmployeeCards] PRIMARY KEY CLUSTERED ([UserID] ASC)
);
GO
CREATE TABLE [Nexus].[MinReports] (
    [ReportID]     INT             IDENTITY (1, 1) NOT NULL,
    [WatchID]      INT             NOT NULL,
    [StockID]      INT             NOT NULL,
    [StockCode]    VARCHAR (50)    NULL,
    [PartID]       INT             NOT NULL,
    [PartCode]     NVARCHAR (100)  NULL,
    [PartName]     NVARCHAR (300)  NULL,
    [Qty]          DECIMAL (18, 3) NULL,
    [StockBox]     NVARCHAR (50)   NULL,
    [MinQty]       DECIMAL (18, 3) NULL,
    [MaxQty]       DECIMAL (18, 3) NULL,
    [BelowSince]   DATETIME        NOT NULL,
    [DaysStuck]    DECIMAL (9, 2)  NOT NULL,
    [Reason]       NVARCHAR (1000) NOT NULL,
    [ReportedBy]   NVARCHAR (50)   NOT NULL,
    [ReporterName] NVARCHAR (200)  NULL,
    [ReportedAt]   DATETIME        NOT NULL,
    [ReasonType]   NVARCHAR (60)   NULL,
    [FlowStatus]   VARCHAR (12)    NULL,
    [NextSlot]     TINYINT         NULL,
    [DoneAt]       DATETIME        NULL,
    CONSTRAINT [PK_MinReports] PRIMARY KEY CLUSTERED ([ReportID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_MinReports_Stock]
    ON [Nexus].[MinReports]([StockID] ASC, [ReportedAt] ASC);
GO
CREATE NONCLUSTERED INDEX [IX_MinReports_Flow]
    ON [Nexus].[MinReports]([FlowStatus] ASC, [NextSlot] ASC)
    INCLUDE([StockID]);
GO
CREATE TABLE [Nexus].[MinReportReasons] (
    [ReasonID]    INT           IDENTITY (1, 1) NOT NULL,
    [ReasonText]  NVARCHAR (60) NOT NULL,
    [SortNo]      INT           NOT NULL,
    [UpdatedBy]   NVARCHAR (50) NULL,
    [UpdatedDate] DATETIME      NOT NULL,
    [GroupID]     INT           NULL,
    CONSTRAINT [PK_MinReportReasons] PRIMARY KEY CLUSTERED ([ReasonID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_MinReportReasons_GroupText]
    ON [Nexus].[MinReportReasons]([GroupID] ASC, [ReasonText] ASC);
GO
CREATE TABLE [Nexus].[MinReportSettings] (
    [Id]            INT           NOT NULL,
    [Enabled]       BIT           NOT NULL,
    [StuckDays]     INT           NOT NULL,
    [RemindMinutes] INT           NOT NULL,
    [UpdatedBy]     NVARCHAR (50) NULL,
    [UpdatedDate]   DATETIME      NOT NULL,
    CONSTRAINT [PK_MinReportSettings] PRIMARY KEY CLUSTERED ([Id] ASC)
);
GO
CREATE TABLE [PC].[Flows] (
    [FlowKey] VARCHAR (20)   NOT NULL,
    [StepNo]  INT            NOT NULL,
    [Title]   NVARCHAR (100) NOT NULL,
    [UserID]  NVARCHAR (50)  NOT NULL,
    CONSTRAINT [PK_Flows] PRIMARY KEY CLUSTERED ([FlowKey] ASC, [StepNo] ASC, [UserID] ASC)
);
GO
CREATE TABLE [PC].[WoMonths] (
    [PlanID]      INT            NOT NULL,
    [MonthStart]  DATE           NOT NULL,
    [WorkOrderNo] NVARCHAR (100) NOT NULL,
    [Status]      VARCHAR (10)   NOT NULL,
    [SentBy]      NVARCHAR (50)  NULL,
    [SentAt]      DATETIME2 (0)  NULL,
    [WoSeq]       TINYINT        NOT NULL,
    CONSTRAINT [PK_WoMonths] PRIMARY KEY CLUSTERED ([PlanID] ASC, [MonthStart] ASC, [WoSeq] ASC)
);
GO
CREATE TABLE [PC].[Wof95Log] (
    [LogID]      INT             IDENTITY (1, 1) NOT NULL,
    [Kind]       VARCHAR (10)    NOT NULL,
    [PlanID]     INT             NULL,
    [ItemID]     INT             NULL,
    [MonthStart] DATE            NULL,
    [WoSeq]      TINYINT         NULL,
    [RowKey]     VARCHAR (8)     NULL,
    [Day]        TINYINT         NULL,
    [Action]     VARCHAR (10)    NULL,
    [OldOwner]   NVARCHAR (50)   NULL,
    [OldQty]     DECIMAL (18, 3) NULL,
    [NewQty]     DECIMAL (18, 3) NULL,
    [LoggedAt]   DATETIME2 (0)   NOT NULL,
    CONSTRAINT [PK_Wof95Log] PRIMARY KEY CLUSTERED ([LogID] ASC)
);
GO
CREATE TABLE [PC].[WoEditors] (
    [PlanID] INT           NOT NULL,
    [UserID] NVARCHAR (50) NOT NULL,
    CONSTRAINT [PK_WoEditors] PRIMARY KEY CLUSTERED ([PlanID] ASC, [UserID] ASC)
);
GO
CREATE TABLE [PC].[WoItems] (
    [ItemID]        INT            IDENTITY (1, 1) NOT NULL,
    [PlanID]        INT            NOT NULL,
    [SortNo]        INT            NOT NULL,
    [PartID]        INT            NULL,
    [PartCode]      NVARCHAR (100) NULL,
    [PartA]         NVARCHAR (100) NULL,
    [PartB]         NVARCHAR (100) NULL,
    [PartNo]        NVARCHAR (100) NULL,
    [PartName]      NVARCHAR (200) NULL,
    [PackSize]      INT            NULL,
    [ImageFileName] NVARCHAR (260) NULL,
    [Remark]        NVARCHAR (500) NULL,
    [FromMonth]     DATE           NULL,
    [ToMonth]       DATE           NULL,
    CONSTRAINT [PK_WoItems] PRIMARY KEY CLUSTERED ([ItemID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_WoItems_Plan]
    ON [PC].[WoItems]([PlanID] ASC, [SortNo] ASC);
GO
CREATE TABLE [PC].[WoCells] (
    [ItemID]     INT             NOT NULL,
    [MonthStart] DATE            NOT NULL,
    [RowKey]     VARCHAR (8)     NOT NULL,
    [Day]        TINYINT         NOT NULL,
    [Qty]        DECIMAL (18, 3) NOT NULL,
    [IsManual]   BIT             NOT NULL,
    [WoSeq]      TINYINT         NOT NULL,
    CONSTRAINT [PK_WoCells] PRIMARY KEY CLUSTERED ([ItemID] ASC, [MonthStart] ASC, [WoSeq] ASC, [RowKey] ASC, [Day] ASC)
);
GO
CREATE TABLE [PC].[WoPlans] (
    [PlanID]       INT            IDENTITY (1, 1) NOT NULL,
    [OwnerUserID]  NVARCHAR (50)  NOT NULL,
    [CustomerCode] NVARCHAR (50)  NOT NULL,
    [CustomerName] NVARCHAR (200) NULL,
    [CreatedAt]    DATETIME2 (0)  NOT NULL,
    [UpdatedAt]    DATETIME2 (0)  NOT NULL,
    [IsDeleted]    BIT            NOT NULL,
    [ProdSource]   VARCHAR (10)   NOT NULL,
    CONSTRAINT [PK_WoPlans] PRIMARY KEY CLUSTERED ([PlanID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_WoPlans_OwnerCustomer]
    ON [PC].[WoPlans]([OwnerUserID] ASC, [CustomerCode] ASC) WHERE ([IsDeleted]=(0));
GO
CREATE TABLE [PC].[Wof115Log] (
    [LogID]    INT           IDENTITY (1, 1) NOT NULL,
    [Kind]     VARCHAR (10)  NOT NULL,
    [PlanID]   INT           NULL,
    [ItemID]   INT           NULL,
    [UserID]   VARCHAR (50)  NULL,
    [LoggedAt] DATETIME2 (0) NOT NULL,
    PRIMARY KEY CLUSTERED ([LogID] ASC)
);
GO
CREATE TABLE [PC].[WoApprovals] (
    [PlanID]     INT            NOT NULL,
    [MonthStart] DATE           NOT NULL,
    [StepNo]     INT            NOT NULL,
    [Status]     VARCHAR (10)   NOT NULL,
    [SignedBy]   NVARCHAR (50)  NULL,
    [SignedAt]   DATETIME2 (0)  NULL,
    [Remark]     NVARCHAR (500) NULL,
    [WoSeq]      TINYINT        NOT NULL,
    CONSTRAINT [PK_WoApprovals] PRIMARY KEY CLUSTERED ([PlanID] ASC, [MonthStart] ASC, [WoSeq] ASC, [StepNo] ASC)
);
GO
CREATE TABLE [ProductionPlan].[ProdOrders] (
    [OrderID]     INT            IDENTITY (1, 1) NOT NULL,
    [OrderNo]     NVARCHAR (20)  NOT NULL,
    [BomID]       INT            NOT NULL,
    [PartID]      INT            NOT NULL,
    [MachineCode] NVARCHAR (50)  NULL,
    [PlanDate]    DATE           NOT NULL,
    [Shift]       NVARCHAR (10)  NULL,
    [Qty]         INT            NOT NULL,
    [PerBox]      INT            NOT NULL,
    [Status]      VARCHAR (12)   NOT NULL,
    [Remark]      NVARCHAR (300) NULL,
    [CreatedBy]   NVARCHAR (50)  NULL,
    [CreatedAt]   DATETIME       NOT NULL,
    [UpdatedBy]   NVARCHAR (50)  NULL,
    [UpdatedAt]   DATETIME       NULL,
    [ReleasedBy]  NVARCHAR (50)  NULL,
    [ReleasedAt]  DATETIME       NULL,
    CONSTRAINT [PK_ProdOrders] PRIMARY KEY CLUSTERED ([OrderID] ASC),
    CONSTRAINT [UQ_ProdOrders_No] UNIQUE NONCLUSTERED ([OrderNo] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_ProdOrders_Date]
    ON [ProductionPlan].[ProdOrders]([PlanDate] ASC, [MachineCode] ASC);
GO
CREATE TABLE [ProductionPlan].[ProdOrderKanbans] (
    [OrderID]       INT         NOT NULL,
    [KanbanOrderID] INT         NOT NULL,
    [StepSeq]       INT         NOT NULL,
    [Kind]          VARCHAR (4) NOT NULL,
    CONSTRAINT [PK_ProdOrderKanbans] PRIMARY KEY CLUSTERED ([OrderID] ASC, [KanbanOrderID] ASC)
);
GO
CREATE TABLE [ProductionPlan].[WorkloadRef] (
    [MonthStart] DATE            NOT NULL,
    [RowKey]     VARCHAR (20)    NOT NULL,
    [Pdt]        DECIMAL (18, 4) NULL,
    [Direct]     DECIMAL (18, 6) NULL,
    [Production] DECIMAL (18, 4) NULL,
    [FileName]   NVARCHAR (260)  NULL,
    [FileMonth]  DATE            NULL,
    [UpdatedBy]  VARCHAR (20)    NULL,
    [UpdatedAt]  DATETIME        NOT NULL,
    CONSTRAINT [PK_PP_WorkloadRef] PRIMARY KEY CLUSTERED ([MonthStart] ASC, [RowKey] ASC)
);
GO
CREATE TABLE [ProductionPlan].[WorkloadNotes] (
    [MonthStart] DATE           NOT NULL,
    [RowKey]     VARCHAR (20)   NOT NULL,
    [Note]       NVARCHAR (MAX) NOT NULL,
    [UpdatedBy]  VARCHAR (20)   NULL,
    [UpdatedAt]  DATETIME       NOT NULL,
    CONSTRAINT [PK_PP_WorkloadNotes] PRIMARY KEY CLUSTERED ([MonthStart] ASC, [RowKey] ASC)
);
GO
CREATE TABLE [ProductionPlan].[DailyActuals] (
    [MachineID] INT             NOT NULL,
    [WorkDate]  DATE            NOT NULL,
    [WorkHours] DECIMAL (6, 2)  NULL,
    [Stroke]    DECIMAL (12, 2) NULL,
    [Man]       DECIMAL (6, 2)  NULL,
    [UpdatedBy] NVARCHAR (20)   NULL,
    [UpdatedAt] DATETIME        NOT NULL,
    CONSTRAINT [PK_PP_DailyActuals] PRIMARY KEY CLUSTERED ([MachineID] ASC, [WorkDate] ASC)
);
GO
CREATE TABLE [ProductionPlan].[Settings] (
    [SettingKey]   NVARCHAR (50)   NOT NULL,
    [SettingValue] DECIMAL (18, 6) NOT NULL,
    [Note]         NVARCHAR (200)  NULL,
    [UpdatedBy]    NVARCHAR (20)   NULL,
    [UpdatedAt]    DATETIME        NOT NULL,
    CONSTRAINT [PK_PP_Settings] PRIMARY KEY CLUSTERED ([SettingKey] ASC)
);
GO
CREATE TABLE [ProductionPlan].[MonthPlans] (
    [MonthStart] DATE            NOT NULL,
    [MachineID]  INT             NOT NULL,
    [P1]         DECIMAL (18, 4) NOT NULL,
    [C3]         DECIMAL (18, 6) NULL,
    [QtyLine]    DECIMAL (9, 2)  NULL,
    [TargetEff]  DECIMAL (6, 4)  NULL,
    [ManPower]   DECIMAL (9, 2)  NULL,
    [Source]     NVARCHAR (200)  NULL,
    [UpdatedBy]  NVARCHAR (20)   NULL,
    [UpdatedAt]  DATETIME        NOT NULL,
    CONSTRAINT [PK_PP_MonthPlans] PRIMARY KEY CLUSTERED ([MonthStart] ASC, [MachineID] ASC)
);
GO
CREATE TABLE [ProductionPlan].[ShiftHours] (
    [ShiftID]   INT            IDENTITY (1, 1) NOT NULL,
    [ShiftName] NVARCHAR (80)  NOT NULL,
    [Hours]     DECIMAL (6, 2) NOT NULL,
    [SortNo]    INT            NOT NULL,
    [UpdatedBy] NVARCHAR (20)  NULL,
    [UpdatedAt] DATETIME       NOT NULL,
    CONSTRAINT [PK_PP_ShiftHours] PRIMARY KEY CLUSTERED ([ShiftID] ASC)
);
GO
CREATE TABLE [ProductionPlan].[WorkloadHeads] (
    [MonthStart] DATE           NOT NULL,
    [RowKey]     NVARCHAR (20)  NOT NULL,
    [Direct]     DECIMAL (9, 2) NULL,
    [Ind1]       DECIMAL (9, 2) NULL,
    [Ind2]       DECIMAL (9, 2) NULL,
    [UpdatedBy]  NVARCHAR (20)  NULL,
    [UpdatedAt]  DATETIME       NOT NULL,
    CONSTRAINT [PK_PP_WorkloadHeads] PRIMARY KEY CLUSTERED ([MonthStart] ASC, [RowKey] ASC)
);
GO
CREATE TABLE [ProductionPlan].[Machines] (
    [MachineID]   INT             IDENTITY (1, 1) NOT NULL,
    [Dept]        NVARCHAR (20)   NOT NULL,
    [MachineCode] NVARCHAR (50)   NOT NULL,
    [GroupName]   NVARCHAR (30)   NOT NULL,
    [SubGroup]    NVARCHAR (30)   NULL,
    [SortNo]      INT             NOT NULL,
    [QtyLine]     DECIMAL (9, 2)  NOT NULL,
    [TargetEff]   DECIMAL (6, 4)  NOT NULL,
    [ManPower]    DECIMAL (9, 2)  NOT NULL,
    [SphOverride] DECIMAL (12, 4) NULL,
    [IsActive]    BIT             NOT NULL,
    [CreatedBy]   NVARCHAR (20)   NULL,
    [CreatedAt]   DATETIME        NOT NULL,
    [UpdatedBy]   NVARCHAR (20)   NULL,
    [UpdatedAt]   DATETIME        NOT NULL,
    [StrokeByPcs] BIT             NOT NULL,
    [FromMonth]   DATE            NULL,
    [ToMonth]     DATE            NULL,
    CONSTRAINT [PK_PP_Machines] PRIMARY KEY CLUSTERED ([MachineID] ASC)
);
GO
CREATE UNIQUE NONCLUSTERED INDEX [UX_PP_Machines_Code]
    ON [ProductionPlan].[Machines]([Dept] ASC, [MachineCode] ASC);
GO
CREATE TABLE [ProductionPlan].[MachineParts] (
    [ItemID]       INT            IDENTITY (1, 1) NOT NULL,
    [MachineID]    INT            NOT NULL,
    [SortNo]       INT            NOT NULL,
    [PartAID]      INT            NOT NULL,
    [PartBID]      INT            NULL,
    [ProcessCode]  NVARCHAR (200) NULL,
    [TotalProcess] DECIMAL (9, 3) NOT NULL,
    [PcsPerStroke] DECIMAL (9, 3) NOT NULL,
    [CycleTime]    DECIMAL (9, 3) NOT NULL,
    [StdMan]       DECIMAL (9, 2) NULL,
    [IsActive]     BIT            NOT NULL,
    [CreatedBy]    NVARCHAR (20)  NULL,
    [CreatedAt]    DATETIME       NOT NULL,
    [UpdatedBy]    NVARCHAR (20)  NULL,
    [UpdatedAt]    DATETIME       NOT NULL,
    [FromMonth]    DATE           NULL,
    [ToMonth]      DATE           NULL,
    CONSTRAINT [PK_PP_MachineParts] PRIMARY KEY CLUSTERED ([ItemID] ASC)
);
GO
CREATE NONCLUSTERED INDEX [IX_PP_MachineParts_Machine]
    ON [ProductionPlan].[MachineParts]([MachineID] ASC, [SortNo] ASC)
    INCLUDE([PartAID], [PartBID], [IsActive]);
GO
CREATE TABLE [ProductionPlan].[PcsOverrides] (
    [MonthStart] DATE            NOT NULL,
    [ItemID]     INT             NOT NULL,
    [Pcs]        DECIMAL (14, 2) NOT NULL,
    [UpdatedBy]  NVARCHAR (20)   NULL,
    [UpdatedAt]  DATETIME        NOT NULL,
    CONSTRAINT [PK_PP_PcsOverrides] PRIMARY KEY CLUSTERED ([MonthStart] ASC, [ItemID] ASC)
);
GO
CREATE SYNONYM [CIMS].[ScanQrRunning] FOR [Nexus].[ScanQrRunning];
GO
CREATE SYNONYM [CIMS].[MinReportStocks] FOR [Nexus].[MinReportStocks];
GO
CREATE SYNONYM [CIMS].[PartFieldUnits] FOR [Nexus].[PartFieldUnits];
GO
CREATE SYNONYM [CIMS].[ProductControlSettings] FOR [Nexus].[ProductControlSettings];
GO
CREATE SYNONYM [CIMS].[MinReportFlow] FOR [Nexus].[MinReportFlow];
GO
CREATE SYNONYM [CIMS].[StockBarcodeFormats] FOR [Nexus].[StockBarcodeFormats];
GO
CREATE SYNONYM [CIMS].[LayoutLocations] FOR [Nexus].[LayoutLocations];
GO
CREATE SYNONYM [CIMS].[StockTransfers] FOR [Nexus].[StockTransfers];
GO
CREATE SYNONYM [CIMS].[CustomerWorkdays] FOR [Nexus].[CustomerWorkdays];
GO
CREATE SYNONYM [CIMS].[PartStocks] FOR [Nexus].[PartStocks];
GO
CREATE SYNONYM [CIMS].[MaxMinStockSettings] FOR [Nexus].[MaxMinStockSettings];
GO
CREATE SYNONYM [CIMS].[Parts] FOR [Nexus].[Parts];
GO
CREATE SYNONYM [CIMS].[CoilManageLog] FOR [Nexus].[CoilManageLog];
GO
CREATE SYNONYM [CIMS].[UserScanStocks] FOR [Nexus].[UserScanStocks];
GO
CREATE SYNONYM [CIMS].[ScanTransactions] FOR [Nexus].[ScanTransactions];
GO
CREATE SYNONYM [CIMS].[MaxMinPartConfigs] FOR [Nexus].[MaxMinPartConfigs];
GO
CREATE SYNONYM [CIMS].[Coils] FOR [Nexus].[Coils];
GO
CREATE SYNONYM [CIMS].[ScanDepartments] FOR [Nexus].[ScanDepartments];
GO
CREATE SYNONYM [CIMS].[PRDetails] FOR [Nexus].[PRDetails];
GO
CREATE SYNONYM [CIMS].[Stocks] FOR [Nexus].[Stocks];
GO
CREATE SYNONYM [CIMS].[LayoutTypes] FOR [Nexus].[LayoutTypes];
GO
CREATE SYNONYM [CIMS].[PartFieldDefs] FOR [Nexus].[PartFieldDefs];
GO
CREATE SYNONYM [CIMS].[MinReports] FOR [Nexus].[MinReports];
GO
CREATE SYNONYM [CIMS].[PickListPrintLogs] FOR [Nexus].[PickListPrintLogs];
GO
CREATE SYNONYM [CIMS].[ForecastOrderImports] FOR [Nexus].[ForecastOrderImports];
GO
CREATE SYNONYM [CIMS].[UserScanDisplays] FOR [Nexus].[UserScanDisplays];
GO
CREATE SYNONYM [CIMS].[MinWatch] FOR [Nexus].[MinWatch];
GO
CREATE SYNONYM [CIMS].[MinReportSigns] FOR [Nexus].[MinReportSigns];
GO
CREATE SYNONYM [CIMS].[PRLookups] FOR [Nexus].[PRLookups];
GO
CREATE SYNONYM [CIMS].[PartFieldTypes] FOR [Nexus].[PartFieldTypes];
GO
CREATE SYNONYM [CIMS].[DeductMisses] FOR [Nexus].[DeductMisses];
GO
CREATE SYNONYM [CIMS].[StockImports] FOR [Nexus].[StockImports];
GO
CREATE SYNONYM [CIMS].[MinReportDisplay] FOR [Nexus].[MinReportDisplay];
GO
CREATE SYNONYM [CIMS].[MaxMinFormulas] FOR [Nexus].[MaxMinFormulas];
GO
CREATE SYNONYM [CIMS].[StockDeleteLogs] FOR [Nexus].[StockDeleteLogs];
GO
CREATE SYNONYM [CIMS].[PRHeaders] FOR [Nexus].[PRHeaders];
GO
CREATE SYNONYM [CIMS].[CoilMoves] FOR [Nexus].[CoilMoves];
GO
CREATE SYNONYM [CIMS].[PartFieldOptions] FOR [Nexus].[PartFieldOptions];
GO
CREATE SYNONYM [CIMS].[MinReportSettings] FOR [Nexus].[MinReportSettings];
GO
CREATE SYNONYM [CIMS].[LayoutSettings] FOR [Nexus].[LayoutSettings];
GO
CREATE SYNONYM [CIMS].[MinReportReasons] FOR [Nexus].[MinReportReasons];
GO
CREATE SYNONYM [CIMS].[ScanRpaLayouts] FOR [Nexus].[ScanRpaLayouts];
GO
CREATE SYNONYM [CIMS].[PartFieldValues] FOR [Nexus].[PartFieldValues];
GO
CREATE SYNONYM [CIMS].[ScanAdjustments] FOR [Nexus].[ScanAdjustments];
GO
CREATE SYNONYM [CIMS].[BarcodeFormats] FOR [Nexus].[BarcodeFormats];
GO
CREATE SYNONYM [Core].[SystemLogs] FOR [Nexus].[SystemLogs];
GO
CREATE SYNONYM [Core].[ChatReactions] FOR [Nexus].[ChatReactions];
GO
CREATE SYNONYM [Core].[SupportThreads] FOR [Nexus].[SupportThreads];
GO
CREATE SYNONYM [Core].[ChatMessages] FOR [Nexus].[ChatMessages];
GO
CREATE SYNONYM [Core].[SupportMessages] FOR [Nexus].[SupportMessages];
GO
CREATE SYNONYM [Core].[UserSettings] FOR [Nexus].[UserSettings];
GO
CREATE SYNONYM [Core].[BugLogs] FOR [Nexus].[BugLogs];
GO
CREATE SYNONYM [Core].[Users] FOR [Nexus].[Users];
GO
CREATE SYNONYM [Core].[Permissions] FOR [Nexus].[Permissions];
GO
CREATE SYNONYM [Core].[AdminContacts] FOR [Nexus].[AdminContacts];
GO
ALTER TABLE [Bom].[Steps]
    ADD CONSTRAINT [DF_Bom_Steps_Output] DEFAULT ('WIP') FOR [Output];
GO
ALTER TABLE [Bom].[Products]
    ADD CONSTRAINT [DF_Bom_Products_Created] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Bom].[Products]
    ADD CONSTRAINT [DF_Bom_Products_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Category] DEFAULT (N'CHEMICAL') FOR [Category];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_CAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Line] DEFAULT (N'') FOR [Line];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Dec] DEFAULT ((2)) FOR [Decimals];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Shift] DEFAULT ('DN') FOR [Shifts];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ChemControl].[Parameters]
    ADD CONSTRAINT [DF_Chem_P_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [ChemControl].[Sheets]
    ADD CONSTRAINT [DF_Chem_S_Status] DEFAULT ('DRAFT') FOR [Status];
GO
ALTER TABLE [ChemControl].[Actions]
    ADD CONSTRAINT [DF_Chem_A_CAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ChemControl].[Actions]
    ADD CONSTRAINT [DF_Chem_A_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ChemControl].[SignFlow]
    ADD CONSTRAINT [DF_Chem_Flow_Mode] DEFAULT ('OFF') FOR [Mode];
GO
ALTER TABLE [ChemControl].[SignFlow]
    ADD CONSTRAINT [DF_Chem_Flow_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [ChemControl].[Signs]
    ADD CONSTRAINT [DF_Chem_Signs_Date] DEFAULT (getdate()) FOR [SignedAt];
GO
ALTER TABLE [ChemControl].[Readings]
    ADD CONSTRAINT [DF_Chem_R_CAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ChemControl].[Readings]
    ADD CONSTRAINT [DF_Chem_R_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [EDP].[PartStocks]
    ADD CONSTRAINT [DF_EDP_PartStocks_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [EDP].[PlanTemplates]
    ADD CONSTRAINT [DF_EDP_TPL_DAILY] DEFAULT ((0)) FOR [IS_DAILY];
GO
ALTER TABLE [EDP].[PlanTemplates]
    ADD CONSTRAINT [DF_EDP_TPL_AT] DEFAULT (getdate()) FOR [CREATE_AT];
GO
ALTER TABLE [EDP].[PlanEditLogs]
    ADD CONSTRAINT [DF_EDP_LOG_DATE] DEFAULT (getdate()) FOR [EDIT_DATE];
GO
ALTER TABLE [EDP].[PlanEditLogs]
    ADD CONSTRAINT [DF_EDP_LOG_PROB] DEFAULT ((0)) FOR [IS_PROBLEM];
GO
ALTER TABLE [EDP].[PlanTimeFixLogs]
    ADD CONSTRAINT [DF_EDP_TIMEFIX_AT] DEFAULT (getdate()) FOR [FIXED_AT];
GO
ALTER TABLE [EDP].[PlanHeaders]
    ADD CONSTRAINT [DF_EDP_PLAN_H_AT] DEFAULT (getdate()) FOR [CREATE_AT];
GO
ALTER TABLE [EDP].[PlanHeaders]
    ADD CONSTRAINT [DF_EDP_PLAN_H_STAT] DEFAULT ('READY') FOR [STAT];
GO
ALTER TABLE [EDP].[PlanTemplateCards]
    ADD CONSTRAINT [DF_EDP_TPL_D_VIS] DEFAULT ((1)) FOR [IS_VISIBLE];
GO
ALTER TABLE [EDP].[PlanTemplateCards]
    ADD CONSTRAINT [DF_EDP_TPL_D_SEQ] DEFAULT ((0)) FOR [SEQ];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_ADIF] DEFAULT ((0)) FOR [ACCUM_DIFF_MIN];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_DONE] DEFAULT ((0)) FOR [IS_DONE];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_PROB] DEFAULT ((0)) FOR [IS_PROBLEM];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_HG] DEFAULT ((0)) FOR [HG_PLAN];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_QTY] DEFAULT ((0)) FOR [QTY_PLAN];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_QACT] DEFAULT ((0)) FOR [QTY_ACT];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_STD] DEFAULT ((3.25)) FOR [CUR_STD_TIME_HG];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_TDIF] DEFAULT ((0)) FOR [TIME_DIFF_MIN];
GO
ALTER TABLE [EDP].[PlanCards]
    ADD CONSTRAINT [DF_EDP_D_VIS] DEFAULT ((1)) FOR [IS_VISIBLE];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_VVol] DEFAULT ((1)) FOR [VoiceVolume];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Started] DEFAULT ((1)) FOR [OnlyStarted];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Remind] DEFAULT ((10)) FOR [RemindMinutes];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_SoundOn] DEFAULT ((1)) FOR [SoundOn];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_SoundId] DEFAULT ((15)) FOR [SoundId];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Rate] DEFAULT ((0.9)) FOR [VoiceRate];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Enabled] DEFAULT ((1)) FOR [Enabled];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_AVol] DEFAULT ((1)) FOR [AlarmVolume];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Lead] DEFAULT ((1)) FOR [LeadRepeat];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Gap] DEFAULT ((30)) FOR [GapSeconds];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_Grace] DEFAULT ((0)) FOR [GraceMinutes];
GO
ALTER TABLE [EDP].[AlertSettings]
    ADD CONSTRAINT [DF_EDP_AlertSettings_End] DEFAULT ((1)) FOR [EndChime];
GO
ALTER TABLE [EDP].[ShiftOperators]
    ADD CONSTRAINT [DF_ShiftOperators_At] DEFAULT (getdate()) FOR [SAVED_AT];
GO
ALTER TABLE [EDP].[PlanDailySkips]
    ADD CONSTRAINT [DF_EDP_DSKIP_AT] DEFAULT (getdate()) FOR [CREATE_AT];
GO
ALTER TABLE [EDP].[AlertVoices]
    ADD CONSTRAINT [DF_EDP_AlertVoices_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Kanban].[StationState]
    ADD CONSTRAINT [DF_StationState_Mode] DEFAULT (N'IDLE') FOR [Mode];
GO
ALTER TABLE [Kanban].[StationState]
    ADD CONSTRAINT [DF_StationState_Since] DEFAULT (getdate()) FOR [ModeSince];
GO
ALTER TABLE [Kanban].[Kanbans]
    ADD CONSTRAINT [DF_Kanbans_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Kanban].[Kanbans]
    ADD CONSTRAINT [DF_Kanbans_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Kanban].[Kanbans]
    ADD CONSTRAINT [DF_Kanbans_Type] DEFAULT (N'PRODUCTION') FOR [KanbanType];
GO
ALTER TABLE [Kanban].[Scans]
    ADD CONSTRAINT [DF_Scans_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Kanban].[AccClears]
    ADD CONSTRAINT [DF_AccClears_At] DEFAULT (getdate()) FOR [ClearedAt];
GO
ALTER TABLE [Kanban].[StationAccounts]
    ADD CONSTRAINT [DF_StationAccounts_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Kanban].[Receipts]
    ADD CONSTRAINT [DF_Receipts_At] DEFAULT (getdate()) FOR [ReceivedAt];
GO
ALTER TABLE [Kanban].[Receipts]
    ADD CONSTRAINT [DF_Receipts_Auto] DEFAULT ((0)) FOR [IsAuto];
GO
ALTER TABLE [Kanban].[Receipts]
    ADD CONSTRAINT [DF_Receipts_Status] DEFAULT (N'WAITING') FOR [Status];
GO
ALTER TABLE [Kanban].[Cards]
    ADD CONSTRAINT [DF_Cards_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Kanban].[Cards]
    ADD CONSTRAINT [DF_Cards_Step] DEFAULT ((0)) FOR [StepIndex];
GO
ALTER TABLE [Kanban].[Cards]
    ADD CONSTRAINT [DF_Cards_Released] DEFAULT ((1)) FOR [Released];
GO
ALTER TABLE [Kanban].[Cards]
    ADD CONSTRAINT [DF_Cards_Status] DEFAULT (N'QUEUE') FOR [Status];
GO
ALTER TABLE [Kanban].[StationSessions]
    ADD CONSTRAINT [DF_StationSessions_Login] DEFAULT (getdate()) FOR [LoginAt];
GO
ALTER TABLE [Kanban].[Rules]
    ADD CONSTRAINT [DF_Rules_Auto] DEFAULT ((0)) FOR [AutoReceive];
GO
ALTER TABLE [Kanban].[Rules]
    ADD CONSTRAINT [DF_Rules_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Kanban].[KanbanTypes]
    ADD CONSTRAINT [DF_KanbanTypes_Sort] DEFAULT ((0)) FOR [SortOrder];
GO
ALTER TABLE [Kanban].[KanbanTypes]
    ADD CONSTRAINT [DF_KanbanTypes_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Kanban].[PointState]
    ADD CONSTRAINT [DF_PointState_Since] DEFAULT (getdate()) FOR [ModeSince];
GO
ALTER TABLE [Kanban].[PointState]
    ADD CONSTRAINT [DF_PointState_Mode] DEFAULT (N'IDLE') FOR [Mode];
GO
ALTER TABLE [Kanban].[WorkLogs]
    ADD CONSTRAINT [DF_WorkLogs_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Kanban].[Formulas]
    ADD CONSTRAINT [DF_KFormulas_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Kanban].[Formulas]
    ADD CONSTRAINT [DF_KFormulas_Default] DEFAULT ((0)) FOR [IsDefault];
GO
ALTER TABLE [Kanban].[Formulas]
    ADD CONSTRAINT [DF_KFormulas_Allow] DEFAULT ((0)) FOR [AllowancePct];
GO
ALTER TABLE [Kanban].[Formulas]
    ADD CONSTRAINT [DF_KFormulas_Round] DEFAULT (N'UP') FOR [RoundMode];
GO
ALTER TABLE [Kanban].[Formulas]
    ADD CONSTRAINT [DF_KFormulas_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Kanban].[Orders]
    ADD CONSTRAINT [DF_Orders_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Kanban].[CardStepPcs]
    ADD CONSTRAINT [DF_CardStepPcs_Ng] DEFAULT ((0)) FOR [NgPcs];
GO
ALTER TABLE [Kanban].[CardStepPcs]
    ADD CONSTRAINT [DF_CardStepPcs_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Kanban].[CardStepPcs]
    ADD CONSTRAINT [DF_CardStepPcs_Fg] DEFAULT ((0)) FOR [FgPcs];
GO
ALTER TABLE [Kanban].[CardMoves]
    ADD CONSTRAINT [DF_CardMoves_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Kanban].[ProblemReasons]
    ADD CONSTRAINT [DF_ProblemReasons_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Kanban].[ProblemReasons]
    ADD CONSTRAINT [DF_ProblemReasons_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [LG].[DsItems]
    ADD CONSTRAINT [DF_LG_DsItems_At] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [LG].[DsItems]
    ADD CONSTRAINT [DF_LG_DsItems_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [LG].[DsItems]
    ADD CONSTRAINT [DF_LG_DsItems_Del] DEFAULT ((0)) FOR [IsDeleted];
GO
ALTER TABLE [LG].[DsCells]
    ADD CONSTRAINT [DF_LG_DsCells_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [LG].[DsRows]
    ADD CONSTRAINT [DF_LG_DsRows_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [LG].[DsFiles]
    ADD CONSTRAINT [DF_LG_DsFiles_Date] DEFAULT (getdate()) FOR [ImportedDate];
GO
ALTER TABLE [LG].[DsFiles]
    ADD CONSTRAINT [DF_LG_DsFiles_Cells] DEFAULT ((0)) FOR [Cells];
GO
ALTER TABLE [LG].[DsFiles]
    ADD CONSTRAINT [DF_LG_DsFiles_Parts] DEFAULT ((0)) FOR [Parts];
GO
ALTER TABLE [Master].[Machines]
    ADD CONSTRAINT [DF_Machines_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[Machines]
    ADD CONSTRAINT [DF_Machines_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[Machines]
    ADD CONSTRAINT [DF_Machines_Status] DEFAULT (N'ACTIVE') FOR [Status];
GO
ALTER TABLE [Master].[LineSideStores]
    ADD CONSTRAINT [DF_LineSideStores_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[LineSideStores]
    ADD CONSTRAINT [DF_LineSideStores_Type] DEFAULT (N'FINAL') FOR [StoreType];
GO
ALTER TABLE [Master].[LineSideStores]
    ADD CONSTRAINT [DF_LineSideStores_Status] DEFAULT (N'ACTIVE') FOR [Status];
GO
ALTER TABLE [Master].[LineSideStores]
    ADD CONSTRAINT [DF_LineSideStores_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[Suppliers]
    ADD CONSTRAINT [DF_Suppliers_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[Suppliers]
    ADD CONSTRAINT [DF_Suppliers_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Master].[Suppliers]
    ADD CONSTRAINT [DF_Suppliers_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[ProductionZones]
    ADD CONSTRAINT [DF_ProductionZones_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[ProductionZones]
    ADD CONSTRAINT [DF_ProductionZones_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[ProductionZones]
    ADD CONSTRAINT [DF_ProductionZones_Status] DEFAULT (N'ACTIVE') FOR [Status];
GO
ALTER TABLE [Master].[Customers]
    ADD CONSTRAINT [DF_Customers_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[Customers]
    ADD CONSTRAINT [DF_Customers_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Master].[Customers]
    ADD CONSTRAINT [DF_Customers_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[Molds]
    ADD CONSTRAINT [DF_Molds_Status] DEFAULT (N'ACTIVE') FOR [Status];
GO
ALTER TABLE [Master].[Molds]
    ADD CONSTRAINT [DF_Molds_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[Molds]
    ADD CONSTRAINT [DF_Molds_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[CompanyBreaks]
    ADD CONSTRAINT [DF_CompanyBreaks_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Master].[CompanyBreaks]
    ADD CONSTRAINT [DF_CompanyBreaks_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Master].[CompanyBreaks]
    ADD CONSTRAINT [DF_CompanyBreaks_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[Workstations]
    ADD CONSTRAINT [DF_Workstations_Created] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Master].[Workstations]
    ADD CONSTRAINT [DF_Workstations_Status] DEFAULT (N'ACTIVE') FOR [Status];
GO
ALTER TABLE [Master].[Workstations]
    ADD CONSTRAINT [DF_Workstations_Operators] DEFAULT ((1)) FOR [Operators];
GO
ALTER TABLE [Master].[Workstations]
    ADD CONSTRAINT [DF_Workstations_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_Version] DEFAULT ((1)) FOR [Version];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_ChartType] DEFAULT (N'Initial') FOR [ChartType];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_NodeCount] DEFAULT ((0)) FOR [NodeCount];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_UpdatedAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_IsDeleted] DEFAULT ((0)) FOR [IsDeleted];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_EdgeCount] DEFAULT ((0)) FOR [EdgeCount];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_Status] DEFAULT (N'Draft') FOR [Status];
GO
ALTER TABLE [Mifc].[Charts]
    ADD CONSTRAINT [DF_MifcCharts_CreatedAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Mifc].[Tools]
    ADD CONSTRAINT [DF_MifcTools_IsBuiltIn] DEFAULT ((0)) FOR [IsBuiltIn];
GO
ALTER TABLE [Mifc].[Tools]
    ADD CONSTRAINT [DF_MifcTools_IsActive] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Mifc].[Tools]
    ADD CONSTRAINT [DF_MifcTools_UpdatedAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Mifc].[Tools]
    ADD CONSTRAINT [DF_MifcTools_SortNo] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Mifc].[Tools]
    ADD CONSTRAINT [DF_MifcTools_CreatedAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Mifc].[ChartHistories]
    ADD CONSTRAINT [DF_MifcChartHistories_At] DEFAULT (getdate()) FOR [ChangedAt];
GO
ALTER TABLE [Nexus].[CustomerWorkdays]
    ADD CONSTRAINT [DF_CUSTWD_DATE] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[PartFieldOptions]
    ADD CONSTRAINT [DF_PartFieldOptions_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[PartFieldOptions]
    ADD CONSTRAINT [DF_PartFieldOptions_Created] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[PartDocuments]
    ADD CONSTRAINT [DF_PartDocuments_Seq] DEFAULT ((1)) FOR [Seq];
GO
ALTER TABLE [Nexus].[PartDocuments]
    ADD CONSTRAINT [DF_PartDocuments_At] DEFAULT (getdate()) FOR [UploadedAt];
GO
ALTER TABLE [Nexus].[PartDocuments]
    ADD CONSTRAINT [DF_PartDocuments_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Nexus].[ScanDepartments]
    ADD CONSTRAINT [DF_ScanDepartments_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[ScanDepartments]
    ADD CONSTRAINT [DF_ScanDepartments_SortNo] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[PRLookups]
    ADD CONSTRAINT [DF_PRLK_LAST] DEFAULT (getdate()) FOR [LastUsed];
GO
ALTER TABLE [Nexus].[PRLookups]
    ADD CONSTRAINT [DF_PRLK_COUNT] DEFAULT ((1)) FOR [UseCount];
GO
ALTER TABLE [Nexus].[MinReportSigns]
    ADD CONSTRAINT [DF_MinReportSigns_Date] DEFAULT (getdate()) FOR [SignedAt];
GO
ALTER TABLE [Nexus].[UserOrgOptions]
    ADD CONSTRAINT [DF_UserOrgOptions_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[UserOrgOptions]
    ADD CONSTRAINT [DF_UserOrgOptions_At] DEFAULT (sysdatetime()) FOR [UpdatedAt];
GO
ALTER TABLE [Nexus].[PartStocks]
    ADD CONSTRAINT [DF_PSTK_UDATE] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[PartStocks]
    ADD CONSTRAINT [DF_PSTK_QTY_BOX] DEFAULT ((0)) FOR [BoxQuantity];
GO
ALTER TABLE [Nexus].[PartStocks]
    ADD CONSTRAINT [DF_PSTK_QTY] DEFAULT ((0)) FOR [Quantity];
GO
ALTER TABLE [Nexus].[PartStocks]
    ADD CONSTRAINT [DF_PSTK_IS_SHOW] DEFAULT ((1)) FOR [IsShow];
GO
ALTER TABLE [Nexus].[DeductMisses]
    ADD CONSTRAINT [DF_DeductMisses_Status] DEFAULT ('RECEIVED') FOR [Status];
GO
ALTER TABLE [Nexus].[DeductMisses]
    ADD CONSTRAINT [DF_DeductMisses_Date] DEFAULT (getdate()) FOR [ScanDate];
GO
ALTER TABLE [Nexus].[DeductMisses]
    ADD CONSTRAINT [DF_DeductMisses_Deducted] DEFAULT ((0)) FOR [Deducted];
GO
ALTER TABLE [Nexus].[PRHeaders]
    ADD DEFAULT ('N') FOR [IsExported];
GO
ALTER TABLE [Nexus].[PRHeaders]
    ADD DEFAULT ('Waiting') FOR [Status];
GO
ALTER TABLE [Nexus].[PRHeaders]
    ADD DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[PRHeaders]
    ADD DEFAULT (getdate()) FOR [PRDate];
GO
ALTER TABLE [Nexus].[Coils]
    ADD CONSTRAINT [DF_Coils_Received] DEFAULT (getdate()) FOR [ReceivedDate];
GO
ALTER TABLE [Nexus].[Coils]
    ADD CONSTRAINT [DF_Coils_Status] DEFAULT ('IN') FOR [Status];
GO
ALTER TABLE [Nexus].[Coils]
    ADD CONSTRAINT [DF_Coils_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[Coils]
    ADD CONSTRAINT [DF_Coils_Weight] DEFAULT ((0)) FOR [WeightKG];
GO
ALTER TABLE [Nexus].[BarcodeFormats]
    ADD CONSTRAINT [DF_FMT_DELIMMODE] DEFAULT ('CHAR') FOR [DelimiterMode];
GO
ALTER TABLE [Nexus].[BarcodeFormats]
    ADD CONSTRAINT [DF_FMT_CDATE] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Nexus].[BarcodeFormats]
    ADD CONSTRAINT [DF_FMT_CODEPREFIX] DEFAULT ('NONE') FOR [CodePrefix];
GO
ALTER TABLE [Nexus].[BarcodeFormats]
    ADD CONSTRAINT [DF_FMT_ACTIVE] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Nexus].[SupportThreads]
    ADD CONSTRAINT [DF_SupportThreads_LastSender] DEFAULT (N'USER') FOR [LastSender];
GO
ALTER TABLE [Nexus].[SupportThreads]
    ADD CONSTRAINT [DF_SupportThreads_UpdatedAt] DEFAULT (sysdatetime()) FOR [UpdatedAt];
GO
ALTER TABLE [Nexus].[SupportThreads]
    ADD CONSTRAINT [DF_SupportThreads_CreatedAt] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[SupportThreads]
    ADD CONSTRAINT [DF_SupportThreads_Status] DEFAULT (N'OPEN') FOR [Status];
GO
ALTER TABLE [Nexus].[Permissions]
    ADD DEFAULT ('N') FOR [CanEdit];
GO
ALTER TABLE [Nexus].[Permissions]
    ADD DEFAULT ('N') FOR [CanDelete];
GO
ALTER TABLE [Nexus].[Permissions]
    ADD DEFAULT ('N') FOR [CanView];
GO
ALTER TABLE [Nexus].[Permissions]
    ADD DEFAULT ('N') FOR [CanAdd];
GO
ALTER TABLE [Nexus].[Permissions]
    ADD DEFAULT ('N') FOR [CanApprove];
GO
ALTER TABLE [Nexus].[ScanQrRunning]
    ADD CONSTRAINT [DF_ScanQrRunning_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[CoilMoves]
    ADD CONSTRAINT [DF_CoilMoves_Undone] DEFAULT ((0)) FOR [Undone];
GO
ALTER TABLE [Nexus].[CoilMoves]
    ADD CONSTRAINT [DF_CoilMoves_Date] DEFAULT (getdate()) FOR [MoveDate];
GO
ALTER TABLE [Nexus].[SupportMessages]
    ADD CONSTRAINT [DF_SupportMessages_IsAdmin] DEFAULT ((0)) FOR [IsAdmin];
GO
ALTER TABLE [Nexus].[SupportMessages]
    ADD CONSTRAINT [DF_SupportMessages_CreatedAt] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[LayoutTypes]
    ADD CONSTRAINT [DF_LayoutTypes_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[LayoutTypes]
    ADD CONSTRAINT [DF_LayoutTypes_Created] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_NotSetButton] DEFAULT ((0)) FOR [NotSetButton];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_ISUP] DEFAULT ((0)) FOR [InSupplier];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CPARTNO] DEFAULT ((0)) FOR [ShowColPartNumber];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CRMK] DEFAULT ((1)) FOR [ShowColRemark];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CNAME] DEFAULT ((1)) FOR [ShowColName];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_UNIT] DEFAULT ('KG') FOR [Unit];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_MAIN] DEFAULT ((0)) FOR [IsMain];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_OSUP] DEFAULT ((0)) FOR [OutSupplier];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CMODEL] DEFAULT ((0)) FOR [ShowColModel];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_IXLS] DEFAULT ((0)) FOR [InExcel];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_AllowDecimal] DEFAULT ((0)) FOR [AllowDecimal];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_MMBASIS] DEFAULT ('UNIT') FOR [MaxMinBasis];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CCUST] DEFAULT ((0)) FOR [ShowColCustomer];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_ShowColPartB] DEFAULT ((0)) FOR [ShowColPartB];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_InSupplierImport] DEFAULT ((0)) FOR [InSupplierImport];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_IPL] DEFAULT ((0)) FOR [InPickList];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CQTY] DEFAULT ((1)) FOR [ShowColQuantity];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_SORT] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CPARTA] DEFAULT ((0)) FOR [ShowColPartA];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CCODE] DEFAULT ((1)) FOR [ShowColCode];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_OPL] DEFAULT ((0)) FOR [OutPickList];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CNO] DEFAULT ((0)) FOR [ShowColNo];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_GROUPBY] DEFAULT ('CATEGORY') FOR [GroupBy];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_PentaPicking] DEFAULT ((0)) FOR [PentaPicking];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_ISYS] DEFAULT ((0)) FOR [InSystemQR];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CIMG] DEFAULT ((1)) FOR [ShowColImage];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_MAXMIN] DEFAULT ((1)) FOR [UseMaxMin];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CBOX] DEFAULT ((0)) FOR [ShowColStockBox];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_ShowManageStock] DEFAULT ((1)) FOR [ShowManageStock];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_OSYS] DEFAULT ((0)) FOR [OutSystemQR];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CPCS] DEFAULT ((0)) FOR [ShowColStockPcs];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_CDATE] DEFAULT (getdate()) FOR [CreatedDate];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_MST_STOCK_PR_AUTO] DEFAULT ((0)) FOR [AutoPR];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_Stocks_CountCoil] DEFAULT ((0)) FOR [CountCoil];
GO
ALTER TABLE [Nexus].[Stocks]
    ADD CONSTRAINT [DF_STK_OEXCEL] DEFAULT ((0)) FOR [OutExcel];
GO
ALTER TABLE [Nexus].[PartFieldUnits]
    ADD CONSTRAINT [DF_PartFieldUnits_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[PartFieldUnits]
    ADD CONSTRAINT [DF_PartFieldUnits_Group] DEFAULT (N'OTHER') FOR [GroupName];
GO
ALTER TABLE [Nexus].[PartFieldUnits]
    ADD CONSTRAINT [DF_PartFieldUnits_Created] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[MaxMinStockSettings]
    ADD CONSTRAINT [DF_CALCS_AUTO] DEFAULT ((0)) FOR [AutoCalc];
GO
ALTER TABLE [Nexus].[Users]
    ADD DEFAULT ((0)) FOR [IsLocked];
GO
ALTER TABLE [Nexus].[Users]
    ADD DEFAULT ((0)) FOR [IsMasterAdmin];
GO
ALTER TABLE [Nexus].[Users]
    ADD DEFAULT ((0)) FOR [IsOnline];
GO
ALTER TABLE [Nexus].[PRDetails]
    ADD DEFAULT ('Pcs') FOR [Unit];
GO
ALTER TABLE [Nexus].[UserSettings]
    ADD CONSTRAINT [DF_UserSettings_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[CoilManageLog]
    ADD CONSTRAINT [DF_CoilManageLog_Date] DEFAULT (getdate()) FOR [LogDate];
GO
ALTER TABLE [Nexus].[StockDeleteLogs]
    ADD CONSTRAINT [DF_STKDEL_DATE] DEFAULT (getdate()) FOR [DeletedDate];
GO
ALTER TABLE [Nexus].[ChatReactions]
    ADD CONSTRAINT [DF_ChatReactions_CreatedAt] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_DEF] DEFAULT ((0)) FOR [IsDefault];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_WD] DEFAULT ((21)) FOR [DefaultWorkdays];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_DMIN] DEFAULT ((1)) FOR [DefaultMinDays];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_SRC] DEFAULT ('ORDER') FOR [QuantitySource];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_RMODE] DEFAULT ('UP') FOR [RoundMode];
GO
ALTER TABLE [Nexus].[MaxMinFormulas]
    ADD CONSTRAINT [DF_CALCF2_DMAX] DEFAULT ((3)) FOR [DefaultMaxDays];
GO
ALTER TABLE [Nexus].[AdminContacts]
    ADD CONSTRAINT [DF_AdminContacts_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[AdminContacts]
    ADD CONSTRAINT [DF_AdminContacts_SortNo] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[LayoutLocations]
    ADD CONSTRAINT [DF_LayoutLocations_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[LayoutLocations]
    ADD CONSTRAINT [DF_LayoutLocations_Created] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[LayoutSettings]
    ADD CONSTRAINT [DF_LayoutSettings_Sep] DEFAULT (N' ') FOR [QrSep];
GO
ALTER TABLE [Nexus].[LayoutSettings]
    ADD CONSTRAINT [DF_LayoutSettings_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[LayoutSettings]
    ADD CONSTRAINT [DF_LayoutSettings_Fields] DEFAULT ('TYPE,NAME') FOR [QrFields];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_AskDepartment] DEFAULT ((0)) FOR [AskDepartment];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_AskLayout] DEFAULT ((0)) FOR [AskLayout];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_ShowDeduct] DEFAULT ((0)) FOR [ShowDeduct];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_IsPriority] DEFAULT ((0)) FOR [IsPriority];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_AskEmployee] DEFAULT ((0)) FOR [AskEmployee];
GO
ALTER TABLE [Nexus].[UserScanStocks]
    ADD CONSTRAINT [DF_UserScanStocks_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[StockImports]
    ADD CONSTRAINT [DF_IMP_DATE] DEFAULT (getdate()) FOR [ImportDate];
GO
ALTER TABLE [Nexus].[StockTransfers]
    ADD CONSTRAINT [DF_TRF_DATE] DEFAULT (getdate()) FOR [TransferDate];
GO
ALTER TABLE [Nexus].[MinReportStocks]
    ADD CONSTRAINT [DF_MinReportStocks_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReportFlow]
    ADD CONSTRAINT [DF_MinReportFlow_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReportFlow]
    ADD CONSTRAINT [DF_MinReportFlow_Mode] DEFAULT ('OFF') FOR [Mode];
GO
ALTER TABLE [Nexus].[ProductControlSettings]
    ADD CONSTRAINT [DF_ProductControlSettings_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReasonGroups]
    ADD CONSTRAINT [DF_MinReasonGroups_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReasonGroups]
    ADD CONSTRAINT [DF_MinReasonGroups_SortNo] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[MinWatchDays]
    ADD CONSTRAINT [DF_MinWatchDays_Moves] DEFAULT ((0)) FOR [Moves];
GO
ALTER TABLE [Nexus].[MinWatchDays]
    ADD CONSTRAINT [DF_MinWatchDays_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Nexus].[PickListPrintLogs]
    ADD DEFAULT (getdate()) FOR [PrintedDate];
GO
ALTER TABLE [Nexus].[PickListPrintLogs]
    ADD CONSTRAINT [DF_PickListPrintLogs_PrintCount] DEFAULT ((1)) FOR [PrintCount];
GO
ALTER TABLE [Nexus].[BugLogs]
    ADD CONSTRAINT [DF_BugLogs_FirstAt] DEFAULT (sysdatetime()) FOR [FirstAt];
GO
ALTER TABLE [Nexus].[BugLogs]
    ADD CONSTRAINT [DF_BugLogs_IsRead] DEFAULT ((0)) FOR [IsRead];
GO
ALTER TABLE [Nexus].[BugLogs]
    ADD CONSTRAINT [DF_BugLogs_LastAt] DEFAULT (sysdatetime()) FOR [LastAt];
GO
ALTER TABLE [Nexus].[BugLogs]
    ADD CONSTRAINT [DF_BugLogs_Hits] DEFAULT ((1)) FOR [Hits];
GO
ALTER TABLE [Nexus].[MaxMinPartConfigs]
    ADD DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MaxMinPartConfigs]
    ADD DEFAULT ((3)) FOR [MaxDays];
GO
ALTER TABLE [Nexus].[MaxMinPartConfigs]
    ADD DEFAULT ((1)) FOR [MinDays];
GO
ALTER TABLE [Nexus].[ScanRpaLayouts]
    ADD CONSTRAINT [DF_ScanRpaLayouts_DateMode] DEFAULT ('PICK') FOR [DateMode];
GO
ALTER TABLE [Nexus].[ScanRpaLayouts]
    ADD CONSTRAINT [DF_ScanRpaLayouts_WriteMode] DEFAULT ('APPEND') FOR [WriteMode];
GO
ALTER TABLE [Nexus].[ScanRpaLayouts]
    ADD CONSTRAINT [DF_ScanRpaLayouts_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[ScanRpaLayouts]
    ADD CONSTRAINT [DF_ScanRpaLayouts_StartRow] DEFAULT ((2)) FOR [StartRow];
GO
ALTER TABLE [Nexus].[ScanAdjustments]
    ADD CONSTRAINT [DF_TRN_SCAN_ADJ_DATE] DEFAULT (getdate()) FOR [AdjustDate];
GO
ALTER TABLE [Nexus].[ScanTransactions]
    ADD CONSTRAINT [DF_TRN_SCAN_IS_CANCEL] DEFAULT ((0)) FOR [IsCancelled];
GO
ALTER TABLE [Nexus].[ScanTransactions]
    ADD DEFAULT (getdate()) FOR [TransactionDate];
GO
ALTER TABLE [Nexus].[Parts]
    ADD DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [Nexus].[Parts]
    ADD CONSTRAINT [DF_Parts_StockQuantity] DEFAULT ((0)) FOR [StockQuantity];
GO
ALTER TABLE [Nexus].[Parts]
    ADD CONSTRAINT [DF_Parts_MainHidden] DEFAULT ((0)) FOR [MainHidden];
GO
ALTER TABLE [Nexus].[Parts]
    ADD DEFAULT ((1)) FOR [IsShowInMaster];
GO
ALTER TABLE [Nexus].[Parts]
    ADD CONSTRAINT [DF_Parts_CoilQuantity] DEFAULT ((0)) FOR [CoilQuantity];
GO
ALTER TABLE [Nexus].[SystemLogs]
    ADD DEFAULT (getdate()) FOR [LogDate];
GO
ALTER TABLE [Nexus].[PartFieldTypes]
    ADD CONSTRAINT [DF_PartFieldTypes_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[PartFieldTypes]
    ADD CONSTRAINT [DF_PartFieldTypes_Created] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[ForecastOrderImports]
    ADD DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[ForecastOrderImports]
    ADD DEFAULT ((0)) FOR [DeliveryQuantity];
GO
ALTER TABLE [Nexus].[UserScanDisplays]
    ADD CONSTRAINT [DF_UserScanDisplays_UpdatedDate] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[ForecastSummary]
    ADD CONSTRAINT [DF_FcSum_D] DEFAULT ((0)) FOR [Delivery];
GO
ALTER TABLE [Nexus].[ForecastSummary]
    ADD CONSTRAINT [DF_FcSum_F] DEFAULT ((0)) FOR [Forecast];
GO
ALTER TABLE [Nexus].[ForecastSummary]
    ADD CONSTRAINT [DF_FcSum_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Nexus].[ForecastSummary]
    ADD CONSTRAINT [DF_FcSum_O] DEFAULT ((0)) FOR [Order];
GO
ALTER TABLE [Nexus].[ChatMessages]
    ADD CONSTRAINT [DF_ChatMessages_CreatedAt] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[ChatMessages]
    ADD CONSTRAINT [DF_ChatMessages_HiddenFrom] DEFAULT ((0)) FOR [HiddenForFrom];
GO
ALTER TABLE [Nexus].[ChatMessages]
    ADD CONSTRAINT [DF_ChatMessages_HiddenTo] DEFAULT ((0)) FOR [HiddenForTo];
GO
ALTER TABLE [Nexus].[PartFieldDefs]
    ADD CONSTRAINT [DF_PartFieldDefs_Created] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [Nexus].[PartFieldDefs]
    ADD CONSTRAINT [DF_PartFieldDefs_Type] DEFAULT ('TEXT') FOR [DataType];
GO
ALTER TABLE [Nexus].[PartFieldDefs]
    ADD CONSTRAINT [DF_PartFieldDefs_Suggest] DEFAULT ((0)) FOR [Suggest];
GO
ALTER TABLE [Nexus].[PartFieldDefs]
    ADD CONSTRAINT [DF_PartFieldDefs_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[PartFieldValues]
    ADD CONSTRAINT [DF_PartFieldValues_Updated] DEFAULT (sysdatetime()) FOR [UpdatedAt];
GO
ALTER TABLE [Nexus].[MinReportDisplay]
    ADD CONSTRAINT [DF_MinReportDisplay_L2] DEFAULT (N'NAME') FOR [Line2];
GO
ALTER TABLE [Nexus].[MinReportDisplay]
    ADD CONSTRAINT [DF_MinReportDisplay_L1] DEFAULT (N'CODE') FOR [Line1];
GO
ALTER TABLE [Nexus].[MinReportDisplay]
    ADD CONSTRAINT [DF_MinReportDisplay_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinWatch]
    ADD CONSTRAINT [DF_MinWatch_Source] DEFAULT ('AUTO') FOR [Source];
GO
ALTER TABLE [Nexus].[DepartmentUsers]
    ADD CONSTRAINT [DF_DepartmentUsers_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[EmployeeCards]
    ADD CONSTRAINT [DF_EmployeeCards_Issued] DEFAULT (getdate()) FOR [IssuedAt];
GO
ALTER TABLE [Nexus].[MinReports]
    ADD CONSTRAINT [DF_MinReports_Date] DEFAULT (getdate()) FOR [ReportedAt];
GO
ALTER TABLE [Nexus].[MinReportReasons]
    ADD CONSTRAINT [DF_MinReportReasons_Updated] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReportReasons]
    ADD CONSTRAINT [DF_MinReportReasons_SortNo] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [Nexus].[MinReportSettings]
    ADD CONSTRAINT [DF_MinReportSettings_On] DEFAULT ((1)) FOR [Enabled];
GO
ALTER TABLE [Nexus].[MinReportSettings]
    ADD CONSTRAINT [DF_MinReportSettings_Days] DEFAULT ((3)) FOR [StuckDays];
GO
ALTER TABLE [Nexus].[MinReportSettings]
    ADD CONSTRAINT [DF_MinReportSettings_Date] DEFAULT (getdate()) FOR [UpdatedDate];
GO
ALTER TABLE [Nexus].[MinReportSettings]
    ADD CONSTRAINT [DF_MinReportSettings_Remind] DEFAULT ((60)) FOR [RemindMinutes];
GO
ALTER TABLE [PC].[WoMonths]
    ADD CONSTRAINT [DF_WoMonths_Status] DEFAULT ('DRAFT') FOR [Status];
GO
ALTER TABLE [PC].[WoMonths]
    ADD CONSTRAINT [DF_WoMonths_Seq] DEFAULT ((1)) FOR [WoSeq];
GO
ALTER TABLE [PC].[WoMonths]
    ADD CONSTRAINT [DF_WoMonths_Wo] DEFAULT (N'') FOR [WorkOrderNo];
GO
ALTER TABLE [PC].[Wof95Log]
    ADD CONSTRAINT [DF_Wof95Log_At] DEFAULT (sysdatetime()) FOR [LoggedAt];
GO
ALTER TABLE [PC].[WoItems]
    ADD CONSTRAINT [DF_WoItems_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [PC].[WoCells]
    ADD CONSTRAINT [DF_WoCells_Manual] DEFAULT ((0)) FOR [IsManual];
GO
ALTER TABLE [PC].[WoCells]
    ADD CONSTRAINT [DF_WoCells_Seq] DEFAULT ((1)) FOR [WoSeq];
GO
ALTER TABLE [PC].[WoPlans]
    ADD CONSTRAINT [DF_WoPlans_ProdSource] DEFAULT ('EDP') FOR [ProdSource];
GO
ALTER TABLE [PC].[WoPlans]
    ADD CONSTRAINT [DF_WoPlans_Created] DEFAULT (sysdatetime()) FOR [CreatedAt];
GO
ALTER TABLE [PC].[WoPlans]
    ADD CONSTRAINT [DF_WoPlans_Updated] DEFAULT (sysdatetime()) FOR [UpdatedAt];
GO
ALTER TABLE [PC].[WoPlans]
    ADD CONSTRAINT [DF_WoPlans_Deleted] DEFAULT ((0)) FOR [IsDeleted];
GO
ALTER TABLE [PC].[Wof115Log]
    ADD DEFAULT (sysdatetime()) FOR [LoggedAt];
GO
ALTER TABLE [PC].[WoApprovals]
    ADD CONSTRAINT [DF_WoApprovals_Seq] DEFAULT ((1)) FOR [WoSeq];
GO
ALTER TABLE [PC].[WoApprovals]
    ADD CONSTRAINT [DF_WoApprovals_Status] DEFAULT ('PENDING') FOR [Status];
GO
ALTER TABLE [ProductionPlan].[ProdOrders]
    ADD CONSTRAINT [DF_ProdOrders_Created] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ProductionPlan].[ProdOrders]
    ADD CONSTRAINT [DF_ProdOrders_Status] DEFAULT ('PLANNED') FOR [Status];
GO
ALTER TABLE [ProductionPlan].[WorkloadRef]
    ADD CONSTRAINT [DF_PP_WorkloadRef_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[WorkloadNotes]
    ADD CONSTRAINT [DF_PP_WorkloadNotes_At] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[DailyActuals]
    ADD CONSTRAINT [DF_PP_Daily_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[Settings]
    ADD CONSTRAINT [DF_PP_Settings_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[MonthPlans]
    ADD CONSTRAINT [DF_PP_MonthPlans_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[ShiftHours]
    ADD CONSTRAINT [DF_PP_Shift_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [ProductionPlan].[ShiftHours]
    ADD CONSTRAINT [DF_PP_Shift_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[WorkloadHeads]
    ADD CONSTRAINT [DF_PP_WLHeads_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Qty] DEFAULT ((1)) FOR [QtyLine];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_ByPcs] DEFAULT ((0)) FOR [StrokeByPcs];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Dept] DEFAULT (N'') FOR [Dept];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_CAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Man] DEFAULT ((1)) FOR [ManPower];
GO
ALTER TABLE [ProductionPlan].[Machines]
    ADD CONSTRAINT [DF_PP_Machines_Eff] DEFAULT ((0.85)) FOR [TargetEff];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_CT] DEFAULT ((3)) FOR [CycleTime];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_Col] DEFAULT ((1)) FOR [PcsPerStroke];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_Proc] DEFAULT ((1)) FOR [TotalProcess];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_Active] DEFAULT ((1)) FOR [IsActive];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_Sort] DEFAULT ((0)) FOR [SortNo];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_CAt] DEFAULT (getdate()) FOR [CreatedAt];
GO
ALTER TABLE [ProductionPlan].[MachineParts]
    ADD CONSTRAINT [DF_PP_MP_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [ProductionPlan].[PcsOverrides]
    ADD CONSTRAINT [DF_PP_PcsOv_UAt] DEFAULT (getdate()) FOR [UpdatedAt];
GO
ALTER TABLE [Bom].[StepLines] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_StepLines_Step] FOREIGN KEY ([StepID]) REFERENCES [Bom].[Steps] ([StepID]) ON DELETE CASCADE;
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Steps_ItemPart] FOREIGN KEY ([ItemPartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Steps_Station] FOREIGN KEY ([StationID]) REFERENCES [Master].[Workstations] ([StationID]);
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Steps_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]);
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Steps_Zone] FOREIGN KEY ([ZoneID]) REFERENCES [Master].[ProductionZones] ([ZoneID]);
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Steps_Product] FOREIGN KEY ([BomID]) REFERENCES [Bom].[Products] ([BomID]) ON DELETE CASCADE;
GO
ALTER TABLE [Bom].[Products] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Products_Final] FOREIGN KEY ([FinalID]) REFERENCES [Master].[LineSideStores] ([StoreID]);
GO
ALTER TABLE [Bom].[Products] WITH NOCHECK
    ADD CONSTRAINT [FK_Bom_Products_Part] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [ChemControl].[Sheets] WITH NOCHECK
    ADD CONSTRAINT [FK_Chem_Sheets_Param] FOREIGN KEY ([ParamID]) REFERENCES [ChemControl].[Parameters] ([ParamID]);
GO
ALTER TABLE [ChemControl].[Actions] WITH NOCHECK
    ADD CONSTRAINT [FK_Chem_Actions_Param] FOREIGN KEY ([ParamID]) REFERENCES [ChemControl].[Parameters] ([ParamID]);
GO
ALTER TABLE [ChemControl].[Signs] WITH NOCHECK
    ADD CONSTRAINT [FK_Chem_Signs_Sheet] FOREIGN KEY ([SheetID]) REFERENCES [ChemControl].[Sheets] ([SheetID]);
GO
ALTER TABLE [ChemControl].[Readings] WITH NOCHECK
    ADD CONSTRAINT [FK_Chem_Readings_Param] FOREIGN KEY ([ParamID]) REFERENCES [ChemControl].[Parameters] ([ParamID]);
GO
ALTER TABLE [EDP].[PlanTemplateCards] WITH NOCHECK
    ADD CONSTRAINT [FK_EDP_TPL_D] FOREIGN KEY ([TPL_ID]) REFERENCES [EDP].[PlanTemplates] ([TPL_ID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[OrderSteps] WITH NOCHECK
    ADD CONSTRAINT [FK_OrderSteps_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[StationState] WITH NOCHECK
    ADD CONSTRAINT [FK_StationState_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [FK_Kanbans_Type] FOREIGN KEY ([KanbanType]) REFERENCES [Kanban].[KanbanTypes] ([Code]);
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [FK_Kanbans_Formula] FOREIGN KEY ([FormulaID]) REFERENCES [Kanban].[Formulas] ([FormulaID]);
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [FK_Kanbans_Bom] FOREIGN KEY ([BomID]) REFERENCES [Bom].[Products] ([BomID]);
GO
ALTER TABLE [Kanban].[Scans] WITH NOCHECK
    ADD CONSTRAINT [FK_Scans_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]);
GO
ALTER TABLE [Kanban].[AccClears] WITH NOCHECK
    ADD CONSTRAINT [FK_AccClears_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[FlowSteps] WITH NOCHECK
    ADD CONSTRAINT [FK_FlowSteps_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[Receipts] WITH NOCHECK
    ADD CONSTRAINT [FK_Receipts_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]);
GO
ALTER TABLE [Kanban].[Receipts] WITH NOCHECK
    ADD CONSTRAINT [FK_Receipts_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]);
GO
ALTER TABLE [Kanban].[Cards] WITH NOCHECK
    ADD CONSTRAINT [FK_Cards_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[Rules] WITH NOCHECK
    ADD CONSTRAINT [FK_Rules_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[WorkLogs] WITH NOCHECK
    ADD CONSTRAINT [FK_WorkLogs_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[Orders] WITH NOCHECK
    ADD CONSTRAINT [FK_Orders_Kanban] FOREIGN KEY ([KanbanID]) REFERENCES [Kanban].[Kanbans] ([KanbanID]);
GO
ALTER TABLE [Kanban].[CardStepPcs] WITH NOCHECK
    ADD CONSTRAINT [FK_CardStepPcs_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [Kanban].[CardMoves] WITH NOCHECK
    ADD CONSTRAINT [FK_CardMoves_Order] FOREIGN KEY ([OrderID]) REFERENCES [Kanban].[Orders] ([OrderID]) ON DELETE CASCADE;
GO
ALTER TABLE [LG].[DsCells] WITH NOCHECK
    ADD CONSTRAINT [FK_LG_DsCells_Item] FOREIGN KEY ([ItemID]) REFERENCES [LG].[DsItems] ([ItemID]);
GO
ALTER TABLE [LG].[DsRows] WITH NOCHECK
    ADD CONSTRAINT [FK_LG_DsRows_File] FOREIGN KEY ([FileID]) REFERENCES [LG].[DsFiles] ([FileID]);
GO
ALTER TABLE [Master].[LineSideStores] WITH NOCHECK
    ADD CONSTRAINT [FK_LineSideStores_Next] FOREIGN KEY ([NextStoreID]) REFERENCES [Master].[LineSideStores] ([StoreID]);
GO
ALTER TABLE [Master].[ProductionZones] WITH NOCHECK
    ADD CONSTRAINT [FK_ProductionZones_Store] FOREIGN KEY ([StoreID]) REFERENCES [Master].[LineSideStores] ([StoreID]);
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [FK_Workstations_Zone] FOREIGN KEY ([ZoneID]) REFERENCES [Master].[ProductionZones] ([ZoneID]);
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [FK_Workstations_NextZone] FOREIGN KEY ([NextZoneID]) REFERENCES [Master].[ProductionZones] ([ZoneID]);
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [FK_Workstations_Store] FOREIGN KEY ([StoreID]) REFERENCES [Master].[LineSideStores] ([StoreID]);
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [FK_Workstations_Final] FOREIGN KEY ([FinalID]) REFERENCES [Master].[LineSideStores] ([StoreID]);
GO
ALTER TABLE [Mifc].[ChartHistories] WITH NOCHECK
    ADD CONSTRAINT [FK_MifcChartHistories_Chart] FOREIGN KEY ([ChartId]) REFERENCES [Mifc].[Charts] ([Id]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PartFieldOptions] WITH NOCHECK
    ADD CONSTRAINT [FK_PartFieldOptions_Field] FOREIGN KEY ([FieldID]) REFERENCES [Nexus].[PartFieldDefs] ([FieldID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[StockBarcodeFormats] WITH NOCHECK
    ADD CONSTRAINT [FK_STKFMT_STOCK] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[StockBarcodeFormats] WITH NOCHECK
    ADD CONSTRAINT [FK_STKFMT_FMT] FOREIGN KEY ([FormatID]) REFERENCES [Nexus].[BarcodeFormats] ([FormatID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PartDocuments] WITH NOCHECK
    ADD CONSTRAINT [FK_PartDocuments_Part] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [Nexus].[PartStocks] WITH NOCHECK
    ADD CONSTRAINT [FK_PSTK_STOCK] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PartStocks] WITH NOCHECK
    ADD CONSTRAINT [FK_PSTK_PART] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [Nexus].[PRHeaders] WITH NOCHECK
    ADD CONSTRAINT [FK_PR_USR] FOREIGN KEY ([UserID]) REFERENCES [Nexus].[Users] ([UserID]);
GO
ALTER TABLE [Nexus].[Coils] WITH NOCHECK
    ADD CONSTRAINT [FK_Coils_Stock] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]);
GO
ALTER TABLE [Nexus].[Coils] WITH NOCHECK
    ADD CONSTRAINT [FK_Coils_Part] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [Nexus].[BarcodeFormats] WITH NOCHECK
    ADD CONSTRAINT [FK_FMT_SOURCE_STOCK] FOREIGN KEY ([SourceStockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE SET NULL;
GO
ALTER TABLE [Nexus].[Permissions] WITH NOCHECK
    ADD CONSTRAINT [FK_PERM_USER] FOREIGN KEY ([UserID]) REFERENCES [Nexus].[Users] ([UserID]);
GO
ALTER TABLE [Nexus].[CoilMoves] WITH NOCHECK
    ADD CONSTRAINT [FK_CoilMoves_Coil] FOREIGN KEY ([CoilID]) REFERENCES [Nexus].[Coils] ([CoilID]);
GO
ALTER TABLE [Nexus].[SupportMessages] WITH NOCHECK
    ADD CONSTRAINT [FK_SupportMessages_Thread] FOREIGN KEY ([ThreadID]) REFERENCES [Nexus].[SupportThreads] ([ThreadID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[MaxMinStockSettings] WITH NOCHECK
    ADD CONSTRAINT [FK_CALC_STOCK_FORMULA] FOREIGN KEY ([FormulaID]) REFERENCES [Nexus].[MaxMinFormulas] ([FormulaID]);
GO
ALTER TABLE [Nexus].[MaxMinStockSettings] WITH NOCHECK
    ADD CONSTRAINT [FK_CALC_STOCK_STOCK] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PRDetails] WITH NOCHECK
    ADD CONSTRAINT [FK_PR_H_D] FOREIGN KEY ([PRNumber]) REFERENCES [Nexus].[PRHeaders] ([PRNumber]);
GO
ALTER TABLE [Nexus].[LayoutLocations] WITH NOCHECK
    ADD CONSTRAINT [FK_LayoutLocations_Type] FOREIGN KEY ([TypeID]) REFERENCES [Nexus].[LayoutTypes] ([TypeID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[StockImports] WITH NOCHECK
    ADD CONSTRAINT [FK_IMP_STOCK] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[MaxMinPartConfigs] WITH NOCHECK
    ADD CONSTRAINT [FK_CONFIG_PT_NEW] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]) ON DELETE CASCADE ON UPDATE CASCADE;
GO
ALTER TABLE [Nexus].[ScanTransactions] WITH NOCHECK
    ADD CONSTRAINT [FK_SCAN_PT_NEW] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]) ON DELETE CASCADE ON UPDATE CASCADE;
GO
ALTER TABLE [Nexus].[ScanTransactions] WITH NOCHECK
    ADD CONSTRAINT [FK_SCAN_USR] FOREIGN KEY ([UserID]) REFERENCES [Nexus].[Users] ([UserID]);
GO
ALTER TABLE [Nexus].[SystemLogs] WITH NOCHECK
    ADD CONSTRAINT [FK_LOG_USR] FOREIGN KEY ([UserID]) REFERENCES [Nexus].[Users] ([UserID]);
GO
ALTER TABLE [Nexus].[PartFieldDefs] WITH NOCHECK
    ADD CONSTRAINT [FK_PartFieldDefs_Stock] FOREIGN KEY ([StockID]) REFERENCES [Nexus].[Stocks] ([StockID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PartFieldValues] WITH NOCHECK
    ADD CONSTRAINT [FK_PartFieldValues_Part] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]) ON DELETE CASCADE;
GO
ALTER TABLE [Nexus].[PartFieldValues] WITH NOCHECK
    ADD CONSTRAINT [FK_PartFieldValues_Field] FOREIGN KEY ([FieldID]) REFERENCES [Nexus].[PartFieldDefs] ([FieldID]) ON DELETE CASCADE;
GO
ALTER TABLE [PC].[WoMonths] WITH NOCHECK
    ADD CONSTRAINT [FK_WoMonths_Plan] FOREIGN KEY ([PlanID]) REFERENCES [PC].[WoPlans] ([PlanID]);
GO
ALTER TABLE [PC].[WoEditors] WITH NOCHECK
    ADD CONSTRAINT [FK_WoEditors_Plan] FOREIGN KEY ([PlanID]) REFERENCES [PC].[WoPlans] ([PlanID]);
GO
ALTER TABLE [PC].[WoItems] WITH NOCHECK
    ADD CONSTRAINT [FK_WoItems_Plan] FOREIGN KEY ([PlanID]) REFERENCES [PC].[WoPlans] ([PlanID]);
GO
ALTER TABLE [PC].[WoItems] WITH NOCHECK
    ADD CONSTRAINT [FK_WoItems_Part] FOREIGN KEY ([PartID]) REFERENCES [Nexus].[Parts] ([PartID]);
GO
ALTER TABLE [PC].[WoCells] WITH NOCHECK
    ADD CONSTRAINT [FK_WoCells_Item] FOREIGN KEY ([ItemID]) REFERENCES [PC].[WoItems] ([ItemID]);
GO
ALTER TABLE [PC].[WoApprovals] WITH NOCHECK
    ADD CONSTRAINT [FK_WoApprovals_Month] FOREIGN KEY ([PlanID], [MonthStart], [WoSeq]) REFERENCES [PC].[WoMonths] ([PlanID], [MonthStart], [WoSeq]);
GO
ALTER TABLE [ProductionPlan].[ProdOrders] WITH NOCHECK
    ADD CONSTRAINT [FK_ProdOrders_Bom] FOREIGN KEY ([BomID]) REFERENCES [Bom].[Products] ([BomID]);
GO
ALTER TABLE [ProductionPlan].[ProdOrderKanbans] WITH NOCHECK
    ADD CONSTRAINT [FK_ProdOrderKanbans_Order] FOREIGN KEY ([OrderID]) REFERENCES [ProductionPlan].[ProdOrders] ([OrderID]);
GO
ALTER TABLE [ProductionPlan].[ProdOrderKanbans] WITH NOCHECK
    ADD CONSTRAINT [FK_ProdOrderKanbans_KOrder] FOREIGN KEY ([KanbanOrderID]) REFERENCES [Kanban].[Orders] ([OrderID]);
GO
ALTER TABLE [ProductionPlan].[DailyActuals] WITH NOCHECK
    ADD CONSTRAINT [FK_PP_Daily_Machine] FOREIGN KEY ([MachineID]) REFERENCES [ProductionPlan].[Machines] ([MachineID]);
GO
ALTER TABLE [ProductionPlan].[MonthPlans] WITH NOCHECK
    ADD CONSTRAINT [FK_PP_MonthPlans_Machine] FOREIGN KEY ([MachineID]) REFERENCES [ProductionPlan].[Machines] ([MachineID]);
GO
ALTER TABLE [ProductionPlan].[MachineParts] WITH NOCHECK
    ADD CONSTRAINT [FK_PP_MachineParts_Machine] FOREIGN KEY ([MachineID]) REFERENCES [ProductionPlan].[Machines] ([MachineID]);
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [CK_Bom_Steps_Output] CHECK ([Output]='FG' OR [Output]='WIP');
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [CK_Bom_Steps_WKind] CHECK ([WithdrawKind]='FG' OR [WithdrawKind]='WIP' OR [WithdrawKind]='COMPONENT' OR [WithdrawKind]='MAT');
GO
ALTER TABLE [Bom].[Steps] WITH NOCHECK
    ADD CONSTRAINT [CK_Bom_Steps_QtyMode] CHECK ([QtyMode]='CUSTOM' OR [QtyMode]='STD');
GO
ALTER TABLE [Bom].[Products] WITH NOCHECK
    ADD CONSTRAINT [CK_Bom_Products_PerBox] CHECK ([PerBox]>(0));
GO
ALTER TABLE [ChemControl].[SignFlow] WITH NOCHECK
    ADD CONSTRAINT [CK_Chem_Flow_Mode] CHECK ([Mode]='ONE' OR [Mode]='ANY' OR [Mode]='OFF');
GO
ALTER TABLE [ChemControl].[SignFlow] WITH NOCHECK
    ADD CONSTRAINT [CK_Chem_Flow_Slot] CHECK ([Slot]>=(1) AND [Slot]<=(4));
GO
ALTER TABLE [ChemControl].[Readings] WITH NOCHECK
    ADD CONSTRAINT [CK_Chem_Readings_Shift] CHECK ([Shift]='N' OR [Shift]='D');
GO
ALTER TABLE [EDP].[PartStocks] WITH NOCHECK
    ADD CONSTRAINT [CK_EDP_PartStocks_Col] CHECK ([PartCol]='PARTB' OR [PartCol]='PARTA');
GO
ALTER TABLE [EDP].[AlertSettings] WITH NOCHECK
    ADD CONSTRAINT [CK_EDP_AlertSettings_One] CHECK ([Id]=(1));
GO
ALTER TABLE [Kanban].[StationState] WITH NOCHECK
    ADD CONSTRAINT [CK_StationState_Mode] CHECK ([Mode]=N'CHANGEOVER' OR [Mode]=N'REPAIR' OR [Mode]=N'BREAK' OR [Mode]=N'RUN' OR [Mode]=N'IDLE');
GO
ALTER TABLE [Kanban].[StationState] WITH NOCHECK
    ADD CONSTRAINT [CK_StationState_Step] CHECK ([StepSeq]>=(1));
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [CK_Kanbans_PerBox] CHECK ([PerBox]>(0));
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [CK_Kanbans_OrderQty] CHECK ([OrderQty]>(0));
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [CK_Kanbans_WithdrawKind] CHECK ([WithdrawKind]='FG' OR [WithdrawKind]='WIP' OR [WithdrawKind]='COMPONENT' OR [WithdrawKind]='MAT');
GO
ALTER TABLE [Kanban].[Kanbans] WITH NOCHECK
    ADD CONSTRAINT [CK_Kanbans_QtyMode] CHECK ([QtyMode]='CUSTOM' OR [QtyMode]='STD');
GO
ALTER TABLE [Kanban].[Scans] WITH NOCHECK
    ADD CONSTRAINT [CK_Scans_Source] CHECK ([Source]='SCAN');
GO
ALTER TABLE [Kanban].[Scans] WITH NOCHECK
    ADD CONSTRAINT [CK_Scans_Qty] CHECK ([Qty]>(0));
GO
ALTER TABLE [Kanban].[FlowSteps] WITH NOCHECK
    ADD CONSTRAINT [CK_FlowSteps_Point] CHECK ([Zone]<>N'LINE-SIDE STORE' AND ([Zone]<>N'STORE' OR ([Point]=N'STORE-WIP' OR [Point]=N'STORE-FG')));
GO
ALTER TABLE [Kanban].[Receipts] WITH NOCHECK
    ADD CONSTRAINT [CK_Receipts_Qty] CHECK ([Qty]>(0));
GO
ALTER TABLE [Kanban].[Receipts] WITH NOCHECK
    ADD CONSTRAINT [CK_Receipts_Status] CHECK ([Status]=N'ORDERED' OR [Status]=N'WAITING');
GO
ALTER TABLE [Kanban].[Cards] WITH NOCHECK
    ADD CONSTRAINT [CK_Cards_Status] CHECK ([Status]=N'DONE' OR [Status]=N'RUNNING' OR [Status]=N'QUEUE');
GO
ALTER TABLE [Kanban].[Rules] WITH NOCHECK
    ADD CONSTRAINT [CK_Rules_Target] CHECK ([TargetQty]>=(0));
GO
ALTER TABLE [Kanban].[PointState] WITH NOCHECK
    ADD CONSTRAINT [CK_PointState_Mode] CHECK ([Mode]=N'CHANGEOVER' OR [Mode]=N'REPAIR' OR [Mode]=N'BREAK' OR [Mode]=N'RUN' OR [Mode]=N'IDLE');
GO
ALTER TABLE [Kanban].[WorkLogs] WITH NOCHECK
    ADD CONSTRAINT [CK_WorkLogs_Seconds] CHECK ([Seconds]>=(0));
GO
ALTER TABLE [Kanban].[WorkLogs] WITH NOCHECK
    ADD CONSTRAINT [CK_WorkLogs_Kind] CHECK ([Kind]=N'IDLE' OR [Kind]=N'CHANGEOVER' OR [Kind]=N'REPAIR' OR [Kind]=N'BREAK' OR [Kind]=N'RUN');
GO
ALTER TABLE [Kanban].[Formulas] WITH NOCHECK
    ADD CONSTRAINT [CK_KFormulas_Allow] CHECK ([AllowancePct]>=(0) AND [AllowancePct]<=(100));
GO
ALTER TABLE [Kanban].[Formulas] WITH NOCHECK
    ADD CONSTRAINT [CK_KFormulas_Round] CHECK ([RoundMode]=N'DOWN' OR [RoundMode]=N'NEAREST' OR [RoundMode]=N'UP');
GO
ALTER TABLE [Kanban].[Orders] WITH NOCHECK
    ADD CONSTRAINT [CK_Orders_Flow] CHECK ([FlowMode]=N'TEMP' OR [FlowMode]=N'STANDARD');
GO
ALTER TABLE [Kanban].[Orders] WITH NOCHECK
    ADD CONSTRAINT [CK_Orders_Qty] CHECK ([Qty]>(0));
GO
ALTER TABLE [Kanban].[CardStepPcs] WITH NOCHECK
    ADD CONSTRAINT [CK_CardStepPcs_Step] CHECK ([StepSeq]>=(1));
GO
ALTER TABLE [Kanban].[CardStepPcs] WITH NOCHECK
    ADD CONSTRAINT [CK_CardStepPcs_Ng] CHECK ([NgPcs]>=(0));
GO
ALTER TABLE [Kanban].[CardStepPcs] WITH NOCHECK
    ADD CONSTRAINT [CK_CardStepPcs_Fg] CHECK ([FgPcs]>=(0));
GO
ALTER TABLE [Kanban].[CardMoves] WITH NOCHECK
    ADD CONSTRAINT [CK_CardMoves_Result] CHECK ([Result]=N'NG' OR [Result]=N'FG');
GO
ALTER TABLE [Kanban].[ProblemReasons] WITH NOCHECK
    ADD CONSTRAINT [CK_ProblemReasons_Kind] CHECK ([Kind] IS NULL OR ([Kind]=N'ALL' OR [Kind]=N'CHANGEOVER' OR [Kind]=N'BREAK' OR [Kind]=N'REPAIR' OR [Kind]=N'NG'));
GO
ALTER TABLE [LG].[DsCells] WITH NOCHECK
    ADD CONSTRAINT [CK_LG_DsCells_Kind] CHECK ([RowKind]='STOCK' OR [RowKind]='BAL' OR [RowKind]='ACTL' OR [RowKind]='PLAN');
GO
ALTER TABLE [LG].[DsCells] WITH NOCHECK
    ADD CONSTRAINT [CK_LG_DsCells_Day] CHECK ([Day]>=(1) AND [Day]<=(31));
GO
ALTER TABLE [LG].[DsRows] WITH NOCHECK
    ADD CONSTRAINT [CK_LG_DsRows_Kind] CHECK ([RowKind]='STOCK' OR [RowKind]='BAL' OR [RowKind]='ACTL' OR [RowKind]='PLAN');
GO
ALTER TABLE [LG].[DsRows] WITH NOCHECK
    ADD CONSTRAINT [CK_LG_DsRows_Day] CHECK ([Day]>=(1) AND [Day]<=(31));
GO
ALTER TABLE [Master].[Machines] WITH NOCHECK
    ADD CONSTRAINT [CK_Machines_Status] CHECK ([Status]=N'INACTIVE' OR [Status]=N'ACTIVE');
GO
ALTER TABLE [Master].[LineSideStores] WITH NOCHECK
    ADD CONSTRAINT [CK_LineSideStores_Status] CHECK ([Status]=N'INACTIVE' OR [Status]=N'ACTIVE');
GO
ALTER TABLE [Master].[LineSideStores] WITH NOCHECK
    ADD CONSTRAINT [CK_LineSideStores_Type] CHECK ([StoreType]=N'FINAL');
GO
ALTER TABLE [Master].[ProductionZones] WITH NOCHECK
    ADD CONSTRAINT [CK_ProductionZones_Status] CHECK ([Status]=N'INACTIVE' OR [Status]=N'ACTIVE');
GO
ALTER TABLE [Master].[Molds] WITH NOCHECK
    ADD CONSTRAINT [CK_Molds_Customer] CHECK ([OwnerType]=N'CUSTOMER' AND [CustomerCode] IS NOT NULL OR [OwnerType]=N'COMPANY' AND [CustomerCode] IS NULL);
GO
ALTER TABLE [Master].[Molds] WITH NOCHECK
    ADD CONSTRAINT [CK_Molds_Status] CHECK ([Status]=N'INACTIVE' OR [Status]=N'REPAIR' OR [Status]=N'ACTIVE');
GO
ALTER TABLE [Master].[Molds] WITH NOCHECK
    ADD CONSTRAINT [CK_Molds_Owner] CHECK ([OwnerType]=N'COMPANY' OR [OwnerType]=N'CUSTOMER');
GO
ALTER TABLE [Master].[CompanyBreaks] WITH NOCHECK
    ADD CONSTRAINT [CK_CompanyBreaks_Shift] CHECK ([Shift]=N'ALL' OR [Shift]=N'NIGHT' OR [Shift]=N'DAY');
GO
ALTER TABLE [Master].[CompanyBreaks] WITH NOCHECK
    ADD CONSTRAINT [CK_CompanyBreaks_Time] CHECK ([StartTime]<>[EndTime]);
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [CK_Workstations_Status] CHECK ([Status]=N'INACTIVE' OR [Status]=N'ACTIVE');
GO
ALTER TABLE [Master].[Workstations] WITH NOCHECK
    ADD CONSTRAINT [CK_Workstations_Operators] CHECK ([Operators]>=(1) AND [Operators]<=(99));
GO
ALTER TABLE [Mifc].[Charts] WITH NOCHECK
    ADD CONSTRAINT [CK_MifcCharts_Status] CHECK ([Status]=N'Active' OR [Status]=N'Draft');
GO
ALTER TABLE [Mifc].[Charts] WITH NOCHECK
    ADD CONSTRAINT [CK_MifcCharts_ChartType] CHECK ([ChartType]=N'Future' OR [ChartType]=N'After' OR [ChartType]=N'Before' OR [ChartType]=N'Initial');
GO
ALTER TABLE [Mifc].[Tools] WITH NOCHECK
    ADD CONSTRAINT [CK_MifcTools_Props] CHECK ([Props] IS NULL OR isjson([Props])=(1));
GO
ALTER TABLE [Mifc].[Tools] WITH NOCHECK
    ADD CONSTRAINT [CK_MifcTools_Kind] CHECK ([Kind]=N'LINE' OR [Kind]=N'SYMBOL');
GO
ALTER TABLE [Mifc].[ChartHistories] WITH NOCHECK
    ADD CONSTRAINT [CK_MifcChartHistories_Action] CHECK ([Action]=N'deleted' OR [Action]=N'flowSaved' OR [Action]=N'updated' OR [Action]=N'created');
GO
ALTER TABLE [Nexus].[PartDocuments] WITH NOCHECK
    ADD CONSTRAINT [CK_PartDocuments_Type] CHECK ([DocType]=N'PACKING' OR [DocType]=N'SKILL' OR [DocType]=N'WI_ABN' OR [DocType]=N'WI_OP' OR [DocType]=N'QPOINT');
GO
ALTER TABLE [Nexus].[PartDocuments] WITH NOCHECK
    ADD CONSTRAINT [CK_PartDocuments_Seq] CHECK ([Seq]>=(1) AND [Seq]<=(50));
GO
ALTER TABLE [Nexus].[UserOrgOptions] WITH NOCHECK
    ADD CONSTRAINT [CK_UserOrgOptions_Kind] CHECK ([Kind]='UNIT' OR [Kind]='SECTION' OR [Kind]='DIVISION' OR [Kind]='POSITION');
GO
ALTER TABLE [Nexus].[PartStocks] WITH NOCHECK
    ADD CONSTRAINT [CK_PartStocks_Quantity] CHECK ([Quantity]>=(0));
GO
ALTER TABLE [Nexus].[Coils] WITH NOCHECK
    ADD CONSTRAINT [CK_Coils_Status] CHECK ([Status]='OUT' OR [Status]='IN');
GO
ALTER TABLE [Nexus].[Stocks] WITH NOCHECK
    ADD CONSTRAINT [CK_Stocks_StockGroup] CHECK ([StockGroup]=N'COATING');
GO
ALTER TABLE [Nexus].[Stocks] WITH NOCHECK
    ADD CONSTRAINT [CK_Stocks_CountUnit] CHECK ([CountUnit]=N'TAG' OR [CountUnit]=N'LOT');
GO
ALTER TABLE [Nexus].[LayoutSettings] WITH NOCHECK
    ADD CONSTRAINT [CK_LayoutSettings_One] CHECK ([Id]=(1));
GO
ALTER TABLE [Nexus].[MinReportFlow] WITH NOCHECK
    ADD CONSTRAINT [CK_MinReportFlow_Mode] CHECK ([Mode]='ONE' OR [Mode]='ANY' OR [Mode]='OFF');
GO
ALTER TABLE [Nexus].[MinReportFlow] WITH NOCHECK
    ADD CONSTRAINT [CK_MinReportFlow_Slot] CHECK ([Slot]>=(1) AND [Slot]<=(4));
GO
ALTER TABLE [Nexus].[Parts] WITH NOCHECK
    ADD CONSTRAINT [CK_Parts_SteelForm] CHECK ([SteelForm]='C' OR [SteelForm]='S' OR [SteelForm]='M');
GO
ALTER TABLE [Nexus].[PartFieldTypes] WITH NOCHECK
    ADD CONSTRAINT [CK_PartFieldTypes_Base] CHECK ([BaseType]='SELECT' OR [BaseType]='DATE' OR [BaseType]='NUMBER' OR [BaseType]='TEXT');
GO
ALTER TABLE [Nexus].[PartFieldDefs] WITH NOCHECK
    ADD CONSTRAINT [CK_PartFieldDefs_Type] CHECK ([DataType]='SELECT' OR [DataType]='DATE' OR [DataType]='NUMBER' OR [DataType]='TEXT');
GO
ALTER TABLE [Nexus].[EmployeeCards] WITH NOCHECK
    ADD CONSTRAINT [CK_EmployeeCards_Version] CHECK ([Version]>=(0));
GO
ALTER TABLE [Nexus].[MinReportSettings] WITH NOCHECK
    ADD CONSTRAINT [CK_MinReportSettings_One] CHECK ([Id]=(1));
GO
ALTER TABLE [PC].[WoMonths] WITH NOCHECK
    ADD CONSTRAINT [CK_WoMonths_Status] CHECK ([Status]='REJECTED' OR [Status]='APPROVED' OR [Status]='SENT' OR [Status]='DRAFT');
GO
ALTER TABLE [PC].[WoMonths] WITH NOCHECK
    ADD CONSTRAINT [CK_WoMonths_Seq] CHECK ([WoSeq]>=(1));
GO
ALTER TABLE [PC].[WoCells] WITH NOCHECK
    ADD CONSTRAINT [CK_WoCells_Day] CHECK ([Day]>=(1) AND [Day]<=(31));
GO
ALTER TABLE [PC].[WoCells] WITH NOCHECK
    ADD CONSTRAINT [CK_WoCells_Row] CHECK ([RowKey]='ST' OR [RowKey]='DEL' OR [RowKey]='PROD_N' OR [RowKey]='PROD_D' OR [RowKey]='ORDER' OR [RowKey]='WO' OR [RowKey]='OR' OR [RowKey]='PL');
GO
ALTER TABLE [PC].[WoCells] WITH NOCHECK
    ADD CONSTRAINT [CK_WoCells_Seq] CHECK ([WoSeq]>=(1));
GO
ALTER TABLE [PC].[WoCells] WITH NOCHECK
    ADD CONSTRAINT [CK_WoCells_Qty] CHECK ([Qty]>=(0));
GO
ALTER TABLE [PC].[WoPlans] WITH NOCHECK
    ADD CONSTRAINT [CK_WoPlans_ProdSource] CHECK ([ProdSource]='NONE' OR [ProdSource]='EDP');
GO
ALTER TABLE [PC].[WoApprovals] WITH NOCHECK
    ADD CONSTRAINT [CK_WoApprovals_Seq] CHECK ([WoSeq]>=(1));
GO
ALTER TABLE [PC].[WoApprovals] WITH NOCHECK
    ADD CONSTRAINT [CK_WoApprovals_Status] CHECK ([Status]='REJECTED' OR [Status]='SIGNED' OR [Status]='PENDING');
GO
ALTER TABLE [ProductionPlan].[ProdOrders] WITH NOCHECK
    ADD CONSTRAINT [CK_ProdOrders_Shift] CHECK ([Shift]=N'NIGHT' OR [Shift]=N'DAY');
GO
ALTER TABLE [ProductionPlan].[ProdOrders] WITH NOCHECK
    ADD CONSTRAINT [CK_ProdOrders_Status] CHECK ([Status]='CANCELLED' OR [Status]='DONE' OR [Status]='RELEASED' OR [Status]='PLANNED');
GO
ALTER TABLE [ProductionPlan].[ProdOrders] WITH NOCHECK
    ADD CONSTRAINT [CK_ProdOrders_Qty] CHECK ([Qty]>(0));
GO
ALTER TABLE [ProductionPlan].[ProdOrders] WITH NOCHECK
    ADD CONSTRAINT [CK_ProdOrders_PerBox] CHECK ([PerBox]>(0));
GO
ALTER TABLE [ProductionPlan].[ProdOrderKanbans] WITH NOCHECK
    ADD CONSTRAINT [CK_ProdOrderKanbans_Kind] CHECK ([Kind]='PW' OR [Kind]='PI');
GO
CREATE SYNONYM [CIMS].[sp_Stock_Delete] FOR [Nexus].[sp_Stock_Delete];
GO
CREATE SYNONYM [CIMS].[vw_DashboardBarChart] FOR [Nexus].[vw_DashboardBarChart];
GO
CREATE SYNONYM [CIMS].[vw_StorePcLive] FOR [Nexus].[vw_StorePcLive];
GO
CREATE SYNONYM [CIMS].[vw_StockMonitoring] FOR [Nexus].[vw_StockMonitoring];
GO
CREATE SYNONYM [CIMS].[sp_MaxMin_Calculate] FOR [Nexus].[sp_MaxMin_Calculate];
GO
CREATE SYNONYM [CIMS].[sp_GetPartByScan] FOR [Nexus].[sp_GetPartByScan];
GO
CREATE SYNONYM [CIMS].[fn_MaxMin_Round] FOR [Nexus].[fn_MaxMin_Round];
GO
CREATE SYNONYM [CIMS].[sp_GetPRList] FOR [Nexus].[sp_GetPRList];
GO
CREATE SYNONYM [CIMS].[sp_Stock_AddQty] FOR [Nexus].[sp_Stock_AddQty];
GO
CREATE SYNONYM [CIMS].[vw_PRReady] FOR [Nexus].[vw_PRReady];
GO
CREATE SYNONYM [CIMS].[sp_Stock_Transfer] FOR [Nexus].[sp_Stock_Transfer];
GO
CREATE SYNONYM [CIMS].[vw_StoreMonitoring] FOR [Nexus].[vw_StoreMonitoring];
GO
CREATE SYNONYM [CIMS].[vw_PartQRReady] FOR [Nexus].[vw_PartQRReady];
GO
CREATE SYNONYM [CIMS].[sp_GetPartForQR] FOR [Nexus].[sp_GetPartForQR];
GO
CREATE SYNONYM [CIMS].[vw_StockSummary] FOR [Nexus].[vw_StockSummary];
GO
CREATE SYNONYM [CIMS].[sp_PR_SaveLookup] FOR [Nexus].[sp_PR_SaveLookup];
GO
CREATE SYNONYM [CIMS].[sp_Stock_GrantViewAll] FOR [Nexus].[sp_Stock_GrantViewAll];
GO
CREATE SYNONYM [CIMS].[vw_DashboardPieChart] FOR [Nexus].[vw_DashboardPieChart];
GO
-- box <-> pieces sync, except coil stocks (coils = scans, not KG / pack size)
CREATE   TRIGGER Nexus.trg_PartStocks_BoxSync
ON Nexus.PartStocks
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL(@@PROCID) > 1 RETURN;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;

    IF NOT EXISTS (SELECT 1 FROM deleted)
    BEGIN
        -- new row without a box count -> derive it from the pieces
        UPDATE ps SET BoxQuantity = CASE WHEN ISNULL(p.PackSize, 0) > 0 THEN CAST(FLOOR(ps.Quantity / p.PackSize) AS INT) ELSE 0 END
        FROM Nexus.PartStocks ps
        JOIN inserted i ON i.StockID = ps.StockID AND i.PartID = ps.PartID
        JOIN Nexus.Parts p ON p.PartID = ps.PartID
        JOIN Nexus.Stocks s ON s.StockID = ps.StockID AND s.CountCoil = 0
        WHERE i.BoxQuantity = 0 AND i.Quantity > 0;
        RETURN;
    END

    IF UPDATE(Quantity) AND NOT UPDATE(BoxQuantity)
        UPDATE ps SET BoxQuantity = CASE WHEN ISNULL(p.PackSize, 0) > 0 THEN CAST(FLOOR(ps.Quantity / p.PackSize) AS INT) ELSE 0 END
        FROM Nexus.PartStocks ps
        JOIN inserted i ON i.StockID = ps.StockID AND i.PartID = ps.PartID
        JOIN deleted d  ON d.StockID = i.StockID AND d.PartID = i.PartID
        JOIN Nexus.Parts p ON p.PartID = ps.PartID
        JOIN Nexus.Stocks s ON s.StockID = ps.StockID AND s.CountCoil = 0
        WHERE i.Quantity <> d.Quantity;
    ELSE IF UPDATE(BoxQuantity) AND NOT UPDATE(Quantity)
        UPDATE ps SET Quantity = ps.BoxQuantity * CASE WHEN ISNULL(p.PackSize, 0) > 0 THEN p.PackSize ELSE 1 END
        FROM Nexus.PartStocks ps
        JOIN inserted i ON i.StockID = ps.StockID AND i.PartID = ps.PartID
        JOIN deleted d  ON d.StockID = i.StockID AND d.PartID = i.PartID
        JOIN Nexus.Parts p ON p.PartID = ps.PartID
        JOIN Nexus.Stocks s ON s.StockID = ps.StockID AND s.CountCoil = 0
        WHERE i.BoxQuantity <> d.BoxQuantity;
END
GO
-- -----------------------------------------------------------------------------------------------------
-- 9) Trigger: a newly created user automatically gets VIEW on the Store (Max-Min) page (SystemID STORE)
--    and VIEW on every stock, main stock included (SystemID = stock code)
-- -----------------------------------------------------------------------------------------------------
CREATE   TRIGGER Nexus.trg_Users_GrantStockView
ON Nexus.Users
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO Nexus.Permissions (UserID, SystemID, CanView, CanAdd, CanEdit, CanDelete, CanApprove)
    SELECT i.UserID, s.StockCode, 'Y', 'N', 'N', 'N', 'N'
    FROM inserted i
    CROSS JOIN Nexus.Stocks s
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Permissions p
                      WHERE p.UserID = i.UserID AND p.SystemID = s.StockCode);

    INSERT INTO Nexus.Permissions (UserID, SystemID, CanView, CanAdd, CanEdit, CanDelete, CanApprove)
    SELECT i.UserID, 'StoreMaxMin', 'Y', 'N', 'N', 'N', 'N'
    FROM inserted i
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Permissions p WHERE p.UserID = i.UserID AND p.SystemID = 'StoreMaxMin');
END
GO
CREATE   TRIGGER Nexus.trg_ScanAdjustments_Rolling3Months ON Nexus.ScanAdjustments AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @cut DATETIME = DATEADD(DAY, 1, CAST(DATEADD(MONTH, -3, CAST(GETDATE() AS DATE)) AS DATETIME));
    IF EXISTS (SELECT 1 FROM Nexus.ScanAdjustments WHERE AdjustDate < @cut)
        DELETE TOP (500) FROM Nexus.ScanAdjustments WHERE AdjustDate < @cut;
END
GO
-- SCAN OUT -> "Waiting" PR (same as before + StockID / PartID)
-- Department / Target Dept = the values used most recently on the PR page (fallback: empty).
-- Wrapped in TRY/CATCH so a PR problem can never block the scan itself.
CREATE   TRIGGER Nexus.trg_ScanTransactions_AutoPR
ON Nexus.ScanTransactions
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT OFF;

    IF NOT EXISTS (SELECT 1 FROM inserted WHERE TransactionType = 'OUT') RETURN;

    BEGIN TRY
        DECLARE @prefix VARCHAR(4) = RIGHT(CAST(YEAR(GETDATE()) AS VARCHAR(4)), 2) + 'PR';

        DECLARE @dept NVARCHAR(200) = ISNULL((SELECT TOP 1 LookupValue FROM Nexus.PRLookups WHERE FieldName = 'DEPT' ORDER BY LastUsed DESC), N'');
        DECLARE @target NVARCHAR(200) = ISNULL((SELECT TOP 1 LookupValue FROM Nexus.PRLookups WHERE FieldName = 'TARGET' ORDER BY LastUsed DESC), N'');

        DECLARE @last INT = ISNULL((
            SELECT MAX(TRY_CAST(RIGHT(PRNumber, 8) AS INT))
            FROM Nexus.PRHeaders WITH (UPDLOCK, HOLDLOCK)
            WHERE PRNumber LIKE @prefix + '%' AND LEN(PRNumber) = 12), 0);

        DECLARE @rows TABLE (RN INT, TransactionID INT, UserID VARCHAR(20), Description NVARCHAR(200), Quantity INT, UNIT NVARCHAR(20), StockCode VARCHAR(30),
                             StockID INT, PartID INT);

        INSERT INTO @rows (RN, TransactionID, UserID, Description, Quantity, UNIT, StockCode, StockID, PartID)
        SELECT ROW_NUMBER() OVER (ORDER BY i.TransactionID), i.TransactionID, i.UserID, p.Description, i.Quantity,
               ISNULL(s.Unit, 'KG'), ISNULL(s.StockCode, 'MAIN'), s.StockID, i.PartID
        FROM inserted i
        JOIN Nexus.Parts p       ON p.PartID = i.PartID
        -- old rows without StockID belong to the main stock
        LEFT JOIN Nexus.Stocks s ON s.StockID = ISNULL(i.StockID, (SELECT TOP 1 m.StockID FROM Nexus.Stocks m WHERE m.IsMain = 1))
        WHERE i.TransactionType = 'OUT'
          AND ISNULL(s.AutoPR, 1) = 1;      -- only stocks switched ON in PR SETTINGS

        IF NOT EXISTS (SELECT 1 FROM @rows) RETURN;

        INSERT INTO Nexus.PRHeaders (PRNumber, PRDate, UserID, RequesterName, RequestDepartment, TargetDepartment, Status, Remark,
                                  IsExported, Source, ScanTransactionID, CreatedAt, StockID)
        SELECT @prefix + RIGHT('00000000' + CAST(@last + r.RN AS VARCHAR(8)), 8),
               CAST(GETDATE() AS DATE), r.UserID, u.FullName, ISNULL(du.DepartmentName, @dept), @target, N'Waiting',
               N'AUTO: SCAN OUT (' + r.StockCode + N')', 'N', 'SCAN_OUT', r.TransactionID, GETDATE(), r.StockID
        FROM @rows r
        LEFT JOIN Nexus.Users u ON u.UserID = r.UserID
        LEFT JOIN Nexus.DepartmentUsers du ON du.UserID = r.UserID;   -- 58: requester's department (User Management > SETUP > DEPARTMENTS)

        INSERT INTO Nexus.PRDetails (PRNumber, Description, RequestQuantity, Unit, PartID)
        SELECT @prefix + RIGHT('00000000' + CAST(@last + r.RN AS VARCHAR(8)), 8), r.Description, r.Quantity, r.UNIT, r.PartID
        FROM @rows r;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> -1
            INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
            VALUES (NULL, 'AUTO_PR_ERROR', N'Scan out -> PR failed: ' + ERROR_MESSAGE(), '', GETDATE());
    END CATCH
END
GO
CREATE   TRIGGER Nexus.trg_ScanTransactions_Rolling3Months ON Nexus.ScanTransactions AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    -- e.g. today 1 Apr -> cut 2 Jan -> rows dated 1 Jan and older are removed
    DECLARE @cut DATETIME = DATEADD(DAY, 1, CAST(DATEADD(MONTH, -3, CAST(GETDATE() AS DATE)) AS DATETIME));
    IF EXISTS (SELECT 1 FROM Nexus.ScanTransactions WHERE TransactionDate < @cut)
        DELETE TOP (500) FROM Nexus.ScanTransactions WHERE TransactionDate < @cut;
END
GO
CREATE   TRIGGER Nexus.trg_SystemLogs_Rolling3Months ON Nexus.SystemLogs AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @cut DATETIME = DATEADD(DAY, 1, CAST(DATEADD(MONTH, -3, CAST(GETDATE() AS DATE)) AS DATETIME));
    IF EXISTS (SELECT 1 FROM Nexus.SystemLogs WHERE LogDate < @cut)
        DELETE TOP (500) FROM Nexus.SystemLogs WHERE LogDate < @cut;
END
GO
SET ANSI_NULLS ON;

SET QUOTED_IDENTIFIER OFF;
GO
-- 2) View: prefer the EDP stock that has HG values
CREATE   VIEW EDP.vw_Parts
AS
SELECT P.PartID                       AS PT_ID,
       P.Category                     AS PT_CAT,
       P.Customer                     AS CUST_CODE,
       P.ImageFileName                AS PT_IMG,
       CASE E.PartCol WHEN 'PARTB' THEN P.PartB ELSE P.PartA END AS PT_CODE,
       P.PartNumber                   AS PT_NO,
       P.Description                  AS PT_NAME,
       F.HG_TYPE,
       F.PCS_HG,
       F.QTY_HG,
       F.STD_CT,
       P.WeightKG                     AS STD_WT,
       ISNULL(F.STD_TIME_HG, 3.25)    AS STD_TIME_HG,
       F.PCS_HG * F.QTY_HG            AS TOTAL_PCS,
       CAST(ISNULL(P.IsActive, 1) AS BIT) AS IS_ACTIVE,
       E.StockID                      AS PT_STOCK,
       E.PartCol                      AS PT_COL
FROM Nexus.Parts P
CROSS APPLY (
    SELECT TOP 1 X.StockID, X.PartCol
    FROM EDP.PartStocks X
    JOIN Nexus.PartStocks S ON S.StockID = X.StockID AND S.PartID = P.PartID
    ORDER BY CASE WHEN EXISTS (SELECT 1 FROM Nexus.PartFieldDefs D
                               JOIN Nexus.PartFieldValues V ON V.FieldID = D.FieldID AND V.PartID = P.PartID
                               WHERE D.StockID = X.StockID AND D.Label IN ('PCS/HG', 'HG QTY')
                                 AND ISNULL(TRY_CAST(V.Value AS INT), 0) > 0) THEN 0 ELSE 1 END,
             X.SortNo, X.StockID
) E
OUTER APPLY (
    SELECT MAX(CASE WHEN D.Label = 'HG TYPE'         THEN V.Value END)                                 AS HG_TYPE,
           MAX(CASE WHEN D.Label = 'PCS/HG'          THEN TRY_CAST(V.Value AS INT) END)                AS PCS_HG,
           MAX(CASE WHEN D.Label = 'HG QTY'          THEN TRY_CAST(V.Value AS INT) END)                AS QTY_HG,
           MAX(CASE WHEN D.Label = 'CT (SEC)'        THEN TRY_CAST(V.Value AS DECIMAL(10,2)) END)      AS STD_CT,
           MAX(CASE WHEN D.Label = 'STD TIME (MIN.)' THEN TRY_CAST(V.Value AS DECIMAL(10,2)) END)      AS STD_TIME_HG
    FROM Nexus.PartFieldDefs D
    JOIN Nexus.PartFieldValues V ON V.FieldID = D.FieldID AND V.PartID = P.PartID
    WHERE D.StockID = E.StockID
) F;
GO
SET ANSI_NULLS, QUOTED_IDENTIFIER ON;
GO
SET ANSI_NULLS ON;

SET QUOTED_IDENTIFIER OFF;
GO
/* รอบจริงของการ์ด (การ์ดเก่าที่ไม่มี ROUND_ID = คิดจากชั่วโมงของเวลาเริ่ม) */
CREATE   VIEW EDP.vw_PlanCards
AS
SELECT D.PLD_ID, D.PLH_ID, D.PT_ID, D.TIME_START, D.TIME_END, D.QTY_PLAN, D.HG_PLAN, D.QTY_ACT, D.HG_ACT,
       D.IS_DONE, D.IS_VISIBLE, D.IS_PROBLEM, D.REMARK, D.ROUND_ID, D.OP_NAME, D.CUR_STD_TIME_HG, D.TOTAL_TIME_MIN,
       EFF_ROUND_ID =
           CASE WHEN EXISTS (SELECT 1 FROM EDP.Rounds R WHERE R.ROUND_ID = D.ROUND_ID) THEN D.ROUND_ID
                ELSE (SELECT TOP 1 R2.ROUND_ID FROM EDP.Rounds R2
                       WHERE TRY_CAST(LEFT(D.TIME_START, 2) AS INT) % 24 >= R2.START_HOUR
                         AND TRY_CAST(LEFT(D.TIME_START, 2) AS INT) % 24 <  R2.END_HOUR
                       ORDER BY R2.ROUND_ID)
           END
FROM EDP.PlanCards D;
GO
SET ANSI_NULLS, QUOTED_IDENTIFIER ON;
GO
CREATE   VIEW Nexus.vw_StoreMonitoring AS
SELECT
    PartID,
    Category AS Category,        -- เนเธเนเธเธฑเธ”เธเธฅเธธเนเธกเนเธ—เธ CustomerCode เน€เธ”เธดเธก
    Supplier AS Supplier,
    ImageFileName AS ImageFileName,
    PartCode AS PartCode,
    Description AS PartName,
    PackSize AS PackSize,
    MaxQuantity AS [Max],
    MinQuantity AS [Min],
    StockQuantity AS QtyStkb,       -- เธ•เธญเธเธเธตเนเน€เธเนเธเธเนเธฒเธเนเธณเธซเธเธฑเธ (เธเธ.) เธ•เธฑเธงเน€เธ”เธตเธขเธง เนเธกเนเธกเธต QTY_STK เนเธขเธเธญเธตเธเธ•เนเธญเนเธ
    Remark AS Remark,
    Status AS Priority,
    Bin AS Bin,
    CASE
        WHEN ISNULL(MaxQuantity, 0) = 0 AND ISNULL(MinQuantity, 0) = 0 THEN 'NO_CONFIG'
        WHEN ISNULL(StockQuantity, 0) < ISNULL(MinQuantity, 0) THEN 'UNDER_MIN'
        WHEN ISNULL(StockQuantity, 0) > ISNULL(MaxQuantity, 0) AND ISNULL(MaxQuantity, 0) > 0 THEN 'OVER_MAX'
        WHEN ISNULL(StockQuantity, 0) >= ISNULL(MinQuantity, 0) AND ISNULL(StockQuantity, 0) <= ISNULL(MaxQuantity, 0) THEN 'NORMAL_GOOD'
        ELSE 'NORMAL'
    END AS StockStatus
FROM Nexus.Parts
WHERE IsActive = 1
  AND IsShowInMaster = 1;
GO
-- 6) Dashboard charts -----------------------------------------------------------------------------------
-- pie: orders per customer of the current month; on the 1st day of a month that has not been imported yet,
--      the previous month is still shown
CREATE   VIEW Nexus.vw_DashboardPieChart AS
WITH mon AS (
    SELECT CASE
             WHEN EXISTS (SELECT 1 FROM Nexus.ForecastOrderImports WHERE TargetDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
                                                               AND TargetDate <  DATEADD(MONTH, 1, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)))
                  OR DAY(GETDATE()) > 1
             THEN DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
             ELSE DATEADD(MONTH, -1, DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1))
           END AS M
),
rows_ AS (
    SELECT s.CustomerCode, ISNULL(s.OrderQuantity, 0) AS OrderQuantity
    FROM Nexus.ForecastOrderImports s CROSS JOIN mon
    WHERE s.TargetDate >= mon.M AND s.TargetDate < DATEADD(MONTH, 1, mon.M)
)
SELECT CustomerCode AS CustomerName,
       SUM(OrderQuantity) AS OrderAmount,
       SUM(OrderQuantity) * 100.0 / NULLIF((SELECT SUM(OrderQuantity) FROM rows_), 0) AS Percentage
FROM rows_
GROUP BY CustomerCode
HAVING SUM(OrderQuantity) > 0;
GO
-- Inventory Registration list: + PART B
CREATE   VIEW Nexus.vw_PartQRReady AS
SELECT
    PartID,
    Category,
    Supplier,
    PartCode,
    Description,
    PackSize,
    ISNULL(QRCode, '-') AS PT_QR_DISPLAY,
    'CAT:'   + ISNULL(Category, '-') +
    ' | CD:' + ISNULL(PartCode, '-') +
    ' | NM:' + ISNULL(Description, '-') +
    ' | Q:'  + CAST(ISNULL(PackSize, 0) AS VARCHAR) +
    ' | BC:' + ISNULL(QRCode, '-') AS PT_QR_FULL,
    StockQuantity,
    MaxQuantity,
    MinQuantity,
    Bin,
    IsActive,
    IsShowInMaster,
    ImageFileName,
    Customer,
    PartA,
    PartNumber,
    Model,
    PartB
FROM Nexus.Parts
WHERE IsActive = 1;
GO
-- bar: Forecast / Order / Delivery per month of the current year
CREATE   VIEW Nexus.vw_DashboardBarChart AS
SELECT LEFT(DATENAME(MONTH, DATEFROMPARTS(YEAR(GETDATE()), MONTH(TargetDate), 1)), 3) AS MonthName,
       MONTH(TargetDate) AS MonthOrder,
       SUM(ISNULL(ForecastQuantity, 0)) AS ForecastValue,
       SUM(ISNULL(OrderQuantity, 0))    AS OrderValue,
       SUM(ISNULL(DeliveryQuantity, 0)) AS DeliveryValue
FROM Nexus.ForecastOrderImports
WHERE YEAR(TargetDate) = YEAR(GETDATE())
GROUP BY MONTH(TargetDate);
GO
CREATE   VIEW Nexus.vw_PRReady AS
SELECT
    h.PRNumber,
    h.PRDate,
    h.UserID,
    COALESCE(NULLIF(LTRIM(RTRIM(h.RequesterName)), N''), u.FullName, N'N/A') AS REQUESTER,
    ISNULL(ISNULL(pp.PartCode, p.PartCode), 'N/A') AS PartCode,
    d.Description,
    d.RequestQuantity,
    d.Unit,
    h.RequestDepartment,
    h.TargetDepartment,
    h.Status,
    h.Remark,
    h.ApprovedBy,
    h.ApprovedDate,
    ISNULL(h.IsExported, 'N')     AS IsExported,
    h.ExportRemark,
    h.ExportDate,
    ISNULL(h.Source, 'MANUAL') AS Source,
    h.ScanTransactionID,
    h.StockID,
    s.StockCode,
    d.PartID,
    -- extra fields for SETUP EXCEL PATH (product of the PR / coil of the scan)
    ISNULL(pp.Bin, p.Bin)               AS Bin,
    ISNULL(pp.PartA, p.PartA)           AS PartA,
    ISNULL(pp.PartB, p.PartB)           AS PartB,
    ISNULL(pp.PartNumber, p.PartNumber) AS PartNumber,
    ISNULL(pp.Model, p.Model)           AS Model,
    CAST(ISNULL(pp.Supplier, p.Supplier) AS NVARCHAR(200)) AS Supplier,
    ISNULL(pp.Customer, p.Customer)     AS Customer,
    ISNULL(pp.Category, p.Category)     AS Category,
    c.CoilNo,
    c.MotherCoil
FROM Nexus.PRHeaders h
JOIN Nexus.PRDetails d      ON d.PRNumber = h.PRNumber
LEFT JOIN Nexus.Users u     ON u.UserID = h.UserID
LEFT JOIN Nexus.Stocks s    ON s.StockID = h.StockID
LEFT JOIN Nexus.Parts pp    ON pp.PartID = d.PartID
-- old rows store the product by name (Description) only: pick one matching product for display
OUTER APPLY (SELECT TOP 1 mp.PartCode, mp.Bin, mp.PartA, mp.PartB, mp.PartNumber, mp.Model, mp.Supplier, mp.Customer, mp.Category
             FROM Nexus.Parts mp WHERE d.PartID IS NULL AND mp.Description = d.Description ORDER BY mp.IsActive DESC, mp.PartID) p
-- coil scanned out by the SCAN OUT that created the PR
OUTER APPLY (SELECT TOP 1 co.CoilNo, co.MotherCoil FROM Nexus.CoilMoves m JOIN Nexus.Coils co ON co.CoilID = m.CoilID
             WHERE h.ScanTransactionID IS NOT NULL AND m.ScanTransactionID = h.ScanTransactionID ORDER BY m.MoveID) c;
GO
CREATE   VIEW Nexus.vw_StorePcLive AS
-- STUB: the old StorePC program does not exist here. Same 19 columns, no rows.
SELECT CAST(NULL AS INT)             AS PartID,
       CAST(NULL AS INT)             AS PT_ID,
       CAST(NULL AS DECIMAL(18,3))   AS QMAX,
       CAST(NULL AS DECIMAL(18,3))   AS QMIN,
       CAST(NULL AS DECIMAL(18,3))   AS Quantity,
       CAST(NULL AS NVARCHAR(MAX))   AS RMK,
       CAST(NULL AS INT)             AS BOXQ,
       CAST(NULL AS NVARCHAR(50))    AS Category,
       CAST(NULL AS NVARCHAR(MAX))   AS Supplier,
       CAST(NULL AS NVARCHAR(MAX))   AS ImageFileName,
       CAST(NULL AS VARCHAR(50))     AS PartCode,
       CAST(NULL AS NVARCHAR(200))   AS Description,
       CAST(NULL AS INT)             AS PackSize,
       CAST(NULL AS INT)             AS Status,
       CAST(NULL AS NVARCHAR(50))    AS Bin,
       CAST(NULL AS NVARCHAR(MAX))   AS Customer,
       CAST(NULL AS NVARCHAR(100))   AS PartA,
       CAST(NULL AS NVARCHAR(MAX))   AS PartNumber,
       CAST(NULL AS NVARCHAR(MAX))   AS Model
WHERE 1 = 0

GO
CREATE   VIEW Nexus.vw_StockMonitoring AS
WITH base AS (
    -- main stock: balance / max / min / remark live in Nexus.Parts
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, p.PartID,
           p.MaxQuantity AS QMAX, p.MinQuantity AS QMIN, ISNULL(p.StockQuantity, 0) AS Quantity, p.Remark AS RMK,
           CASE WHEN s.CountCoil = 1 THEN p.CoilQuantity ELSE CAST(NULL AS INT) END AS BOXQ,   -- KG stock: QTY (COIL) = coils scanned
           p.Category, p.Supplier, p.ImageFileName, p.PartCode, p.Description, p.PackSize, p.Status, p.Bin, p.Customer, p.PartA, p.PartNumber, p.Model, p.SteelForm, p.Unit
    FROM Nexus.Stocks s
    JOIN Nexus.Parts p ON s.IsMain = 1
    WHERE p.IsActive = 1 AND p.IsShowInMaster = 1 AND p.MainHidden = 0   -- 66: hidden rows stay in STORE-MAT (Master Data) but not in the Store table

    UNION ALL

    -- other stocks: balance per part in Nexus.PartStocks
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, p.PartID,
           ps.MaxQuantity, ps.MinQuantity, ps.Quantity, ps.Remark, ps.BoxQuantity,
           p.Category, p.Supplier, p.ImageFileName, p.PartCode, p.Description, p.PackSize, p.Status, p.Bin, p.Customer, p.PartA, p.PartNumber, p.Model, p.SteelForm, p.Unit
    FROM Nexus.PartStocks ps
    JOIN Nexus.Stocks s ON s.StockID = ps.StockID AND s.IsMain = 0 AND s.LiveSource IS NULL
    JOIN Nexus.Parts p  ON p.PartID  = ps.PartID
    WHERE p.IsActive = 1 AND ps.IsShow = 1

    UNION ALL

    -- TEMPORARY: stock shown live from the old StorePC program (read only)
    SELECT s.StockID, s.UseMaxMin, s.MaxMinBasis, s.GroupBy, l.PartID,
           l.QMAX, l.QMIN, l.Quantity, l.RMK, l.BOXQ,
           l.Category, l.Supplier, l.ImageFileName, l.PartCode, l.Description, l.PackSize, l.Status, l.Bin, l.Customer, l.PartA, l.PartNumber, l.Model, CAST(NULL AS CHAR(1)), CAST(NULL AS NVARCHAR(20))
    FROM Nexus.vw_StorePcLive l
    JOIN Nexus.Stocks s ON s.LiveSource = N'StorePC' AND s.IsMain = 0
),
calc AS (
    SELECT b.*,
           -- STOCK (BOX): other stocks keep their own box count (scan = +1 / -1 box), main stock = balance / pack size
           CASE WHEN b.BOXQ IS NOT NULL THEN b.BOXQ WHEN ISNULL(b.PackSize, 0) > 0 THEN CAST(FLOOR(b.Quantity / b.PackSize) AS INT) ELSE 0 END AS BoxQuantity
    FROM base b
)
SELECT
    c.StockID        AS StkId,
    c.PartID,
    c.Category       AS Category,
    c.Supplier       AS Supplier,
    c.ImageFileName  AS ImageFileName,
    c.PartCode       AS PartCode,
    c.Description    AS PartName,
    c.PackSize       AS PackSize,
    c.QMAX           AS [Max],
    c.QMIN           AS [Min],
    c.Quantity       AS QtyStkb,
    c.RMK            AS Remark,
    c.Status         AS Priority,
    c.Bin            AS Bin,
    c.Customer       AS Customer,
    c.PartA          AS PartA,
    c.PartNumber     AS PartNo,
    c.Model          AS Model,
    c.BoxQuantity    AS StockBox,
    c.Quantity       AS StockPcs,
    c.Unit           AS Unit,          -- 101: unit of the part (KG / TON / SHEET / PCS), NULL = not set
    -- group header of the Store table: Category (default) / Customer / Supplier / Material
    -- fixed length (NVARCHAR(200)): Supplier is NVARCHAR(MAX) - a MAX GroupKey makes DISTINCT / ORDER BY ask for a huge memory grant
    CAST(CASE WHEN c.GroupBy = 'CUSTOMER' THEN ISNULL(NULLIF(c.Customer, ''), '-')
              WHEN c.GroupBy = 'SUPPLIER' THEN ISNULL(NULLIF(CAST(c.Supplier AS NVARCHAR(200)), ''), '-')
              -- 70: MATERIAL = steel grade = first word of the part name, cut at ',' or '(' (SPCE 3.2x100xC -> SPCE, SAPH45-P,440P -> SAPH45-P)
              -- 77: steel form first (COIL (M) / SLIT (S) / SHEET (C)), then the grade -> COIL (M) - SPCC-SD
              -- 101: STEEL = steel type only (COIL (M) / SLIT (S) / SHEET (C)), no grade
              WHEN c.GroupBy = 'STEEL' THEN CASE c.SteelForm WHEN 'M' THEN N'COIL (M)' WHEN 'S' THEN N'SLIT (S)' WHEN 'C' THEN N'SHEET (C)' ELSE N'STEEL TYPE NOT SET' END
              WHEN c.GroupBy = 'MATERIAL' THEN CASE c.SteelForm WHEN 'M' THEN N'COIL (M) - ' WHEN 'S' THEN N'SLIT (S) - ' WHEN 'C' THEN N'SHEET (C) - ' ELSE N'' END
                                               + ISNULL(NULLIF(LEFT(g.W, PATINDEX('%[,(]%', g.W + ',') - 1), ''), '-')
              ELSE ISNULL(NULLIF(c.Category, ''), '-') END AS NVARCHAR(200)) AS GroupKey,
    CASE
        WHEN c.UseMaxMin = 0 THEN 'NORMAL'      -- stock without Max/Min: plain rows (not the grey NO_CONFIG look)
        WHEN ISNULL(c.QMAX, 0) = 0 AND ISNULL(c.QMIN, 0) = 0 THEN 'NO_CONFIG'
        -- MAX / MIN compared with Quantity (stock unit) or with STOCK (BOX)
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) < ISNULL(c.QMIN, 0) THEN 'UNDER_MIN'
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) > ISNULL(c.QMAX, 0) AND ISNULL(c.QMAX, 0) > 0 THEN 'OVER_MAX'
        WHEN (CASE WHEN c.MaxMinBasis IN ('BOX', 'COIL') THEN c.BoxQuantity ELSE c.Quantity END) BETWEEN ISNULL(c.QMIN, 0) AND ISNULL(c.QMAX, 0) THEN 'NORMAL_GOOD'
        ELSE 'NORMAL'
    END AS StockStatus
FROM calc c
CROSS APPLY (SELECT LEFT(LTRIM(ISNULL(c.Description, '')), CHARINDEX(' ', LTRIM(ISNULL(c.Description, '')) + ' ') - 1) AS W) g;
GO
-- Card summary: number of items (not quantity) per stock
CREATE   VIEW Nexus.vw_StockSummary AS
SELECT
    s.StockID, s.StockCode, s.StockName, s.Unit, s.IsMain, s.SortNo,
    ISNULL(c.ItemCount, 0) AS ItemCount
FROM Nexus.Stocks s
LEFT JOIN (SELECT StkId, COUNT(*) AS ItemCount FROM Nexus.vw_StockMonitoring GROUP BY StkId) c
       ON c.StkId = s.StockID;
GO
-- 7) views / procedures / function / triggers with the new names ----------------------------------------
-- rounding used by Nexus.sp_MaxMin_Calculate (UP / NEAREST / DOWN)
CREATE   FUNCTION Nexus.fn_MaxMin_Round (@v DECIMAL(18,6), @mode VARCHAR(10))
RETURNS DECIMAL(18,0)
AS
BEGIN
    RETURN CASE @mode WHEN 'DOWN' THEN FLOOR(@v) WHEN 'NEAREST' THEN ROUND(@v, 0) ELSE CEILING(@v) END;
END
GO
-- @StkId: show only the parts in that stock (main = IsShowInMaster / other = row in Nexus.PartStocks), NULL = all
CREATE   PROCEDURE Nexus.sp_GetPartForQR
    @SearchText NVARCHAR(100) = '',
    @StkId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @SearchText = ISNULL(TRIM(@SearchText), '');
    DECLARE @isMain BIT = ISNULL((SELECT IsMain FROM Nexus.Stocks WHERE StockID = @StkId), 0);
    -- 79: search words (spaces / tabs split, empty pieces dropped, max 6)
    DECLARE @w TABLE (W NVARCHAR(110) NOT NULL);
    INSERT INTO @w (W)
    SELECT TOP (6) N'%' + value + N'%' FROM STRING_SPLIT(REPLACE(@SearchText, CHAR(9), N' '), N' ') WHERE value <> N'';

    -- IS_SHOW_VIEW: SHOW/HIDE of the filtered stock (other stock = Nexus.PartStocks.IsShow / main or all = IsShowInMaster)
    SELECT v.*,
           CASE WHEN @StkId IS NOT NULL AND @isMain = 0
                THEN ISNULL((SELECT ps.IsShow FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID), 1)
                -- main / all: in STORE-MAT and not hidden (MainHidden = HIDE that keeps the part in STORE-MAT, Master Data still lists it)
                ELSE CASE WHEN v.IsShowInMaster = 1 AND NOT EXISTS (SELECT 1 FROM Nexus.Parts hp WHERE hp.PartID = v.PartID AND hp.MainHidden = 1) THEN 1 ELSE 0 END END AS IS_SHOW_VIEW
    FROM Nexus.vw_PartQRReady v
    WHERE
        (@StkId IS NULL
         OR (@isMain = 1 AND v.IsShowInMaster = 1)
         OR (@isMain = 0 AND EXISTS (SELECT 1 FROM Nexus.PartStocks ps WHERE ps.StockID = @StkId AND ps.PartID = v.PartID)))
    -- every word must be found somewhere (no word = no filter)
    AND NOT EXISTS (
        SELECT 1 FROM @w x
        WHERE NOT (
               ISNULL(v.PartCode, '')       LIKE x.W
            OR ISNULL(v.Description, '')    LIKE x.W
            OR ISNULL(v.Supplier, '')       LIKE x.W
            OR ISNULL(v.Bin, '')            LIKE x.W
            OR ISNULL(v.Category, '')       LIKE x.W
            OR ISNULL(v.Customer, '')       LIKE x.W
            OR ISNULL(v.PartA, '')          LIKE x.W
            OR ISNULL(v.PartB, '')          LIKE x.W
            OR ISNULL(v.PartNumber, '')     LIKE x.W
            OR ISNULL(v.Model, '')          LIKE x.W
            OR ISNULL(v.PT_QR_DISPLAY, '')  LIKE x.W
            OR CAST(ISNULL(v.PackSize, 0) AS NVARCHAR(30)) LIKE x.W
            -- custom fields (ช่องกรอกเพิ่มเอง)
            OR EXISTS (SELECT 1 FROM Nexus.PartFieldValues pv WHERE pv.PartID = v.PartID AND pv.Value LIKE x.W)
            -- COIL NO / MASTER COIL of the coils in stock
            OR EXISTS (SELECT 1 FROM Nexus.Coils c
                       WHERE c.PartID = v.PartID AND c.Status = 'IN' AND (@StkId IS NULL OR c.StockID = @StkId)
                         AND (c.CoilNo LIKE x.W OR ISNULL(c.MotherCoil, '') LIKE x.W))
        )
    )
    ORDER BY Category ASC, PartCode ASC
    OPTION (MAX_GRANT_PERCENT = 5);   -- small memory grant: does not wait behind other queries (SQL Express)
END
GO
-- 5) Calculation -----------------------------------------------------------------------------------------
--    @StkId NULL = every stock with AutoCalc = 1 (after import) / a stock id = that stock (CALCULATE NOW)
--    @PtId  NULL = every part shown in the Store (Max-Min) of the stock / a part = only that part (after SAVE)
--    Formula of the stock (Nexus.MaxMinStockSettings) or the default formula when the stock has not chosen one.
--    Month used: the latest month <= this month that has an Order (or Forecast) for the customer + part.
--    Parts without an Order / Forecast are left unchanged (reported as skipped).
--    MAX = Round(Qty / Workdays [/ PackSize when the stock MAX / MIN is in BOX]) x MAX DAYS  (MIN the same)
CREATE   PROCEDURE Nexus.sp_MaxMin_Calculate
    @StkId  INT = NULL,
    @PtId   INT = NULL,
    @UserId VARCHAR(20) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @thisMonth DATE = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1);
    DECLARE @defFormula INT = (SELECT TOP 1 FormulaID FROM Nexus.MaxMinFormulas WHERE IsDefault = 1 ORDER BY FormulaID);

    SELECT s.StockID, s.IsMain, s.MaxMinBasis, f.QuantitySource, f.RoundMode, f.DefaultMaxDays, f.DefaultMinDays, f.DefaultWorkdays
    INTO #stk
    FROM Nexus.Stocks s
    LEFT JOIN Nexus.MaxMinStockSettings cs ON cs.StockID = s.StockID
    JOIN Nexus.MaxMinFormulas f ON f.FormulaID = ISNULL(cs.FormulaID, @defFormula)
    WHERE (@StkId IS NULL AND cs.AutoCalc = 1) OR s.StockID = @StkId;

    -- parts shown in the Store (Max-Min) of those stocks
    SELECT v.StkId AS StockID, v.PartID, LTRIM(RTRIM(ISNULL(p.Customer, ''))) AS CUST,
           LTRIM(RTRIM(ISNULL(p.PartA, ''))) AS PARTA, LTRIM(RTRIM(ISNULL(p.PartNumber, ''))) AS PARTNO, LTRIM(RTRIM(p.PartCode)) AS CODE,
           CASE WHEN ISNULL(p.PackSize, 0) > 0 THEN p.PackSize ELSE 1 END AS PSZ,
           ISNULL(c.MaxDays, k.DefaultMaxDays) AS DMAX, ISNULL(c.MinDays, k.DefaultMinDays) AS DMIN,
           k.QuantitySource, k.RoundMode, k.DefaultWorkdays, k.IsMain,
           CASE WHEN k.MaxMinBasis IN ('BOX', 'COIL') THEN 1 ELSE 0 END AS IN_BOX   -- COIL: PACK SIZE = KG per coil
    INTO #parts
    FROM Nexus.vw_StockMonitoring v
    JOIN #stk k ON k.StockID = v.StkId
    JOIN Nexus.Parts p ON p.PartID = v.PartID
    LEFT JOIN Nexus.MaxMinPartConfigs c ON c.StockID = v.StkId AND c.PartID = v.PartID
    WHERE @PtId IS NULL OR v.PartID = @PtId;

    -- monthly quantity per part (latest month <= this month)
    SELECT x.StockID, x.PartID, m.MON, m.Quantity, m.WD_IMPORT
    INTO #qty
    FROM #parts x
    CROSS APPLY (
        SELECT TOP 1 DATEFROMPARTS(YEAR(st.TargetDate), MONTH(st.TargetDate), 1) AS MON,
               CASE WHEN x.QuantitySource = 'FORECAST' THEN SUM(ISNULL(st.ForecastQuantity, 0)) ELSE SUM(ISNULL(st.OrderQuantity, 0)) END AS Quantity,
               MAX(st.WorkDays) AS WD_IMPORT
        FROM Nexus.ForecastOrderImports st
        WHERE LTRIM(RTRIM(ISNULL(st.CustomerCode, ''))) = x.CUST
          AND LTRIM(RTRIM(ISNULL(st.PartACode, ''))) <> ''
          AND LTRIM(RTRIM(st.PartACode)) IN (x.PARTA, x.PARTNO, x.CODE)
          AND st.TargetDate < DATEADD(MONTH, 1, @thisMonth)
        GROUP BY DATEFROMPARTS(YEAR(st.TargetDate), MONTH(st.TargetDate), 1)
        HAVING CASE WHEN x.QuantitySource = 'FORECAST' THEN SUM(ISNULL(st.ForecastQuantity, 0)) ELSE SUM(ISNULL(st.OrderQuantity, 0)) END > 0
        ORDER BY DATEFROMPARTS(YEAR(st.TargetDate), MONTH(st.TargetDate), 1) DESC
    ) m;

    -- workdays: customer calendar > WORK DAYS in the import > formula default
    SELECT x.StockID, x.PartID, x.IsMain, x.DMAX, x.DMIN,
           -- per day (/ pack size when the stock MAX / MIN is in BOX), rounded as set in the formula
           Nexus.fn_MaxMin_Round(q.Quantity / CAST(COALESCE(NULLIF(wd.CNT, 0), NULLIF(q.WD_IMPORT, 0), NULLIF(x.DefaultWorkdays, 0), 1) AS DECIMAL(18,6))
                               / CASE WHEN x.IN_BOX = 1 THEN x.PSZ ELSE 1 END, x.RoundMode) AS PER_DAY
    INTO #per
    FROM #parts x
    JOIN #qty q ON q.StockID = x.StockID AND q.PartID = x.PartID
    OUTER APPLY (SELECT COUNT(*) AS CNT FROM Nexus.CustomerWorkdays w
                 WHERE w.CustomerCode = x.CUST AND w.WorkDate >= q.MON AND w.WorkDate < DATEADD(MONTH, 1, q.MON)) wd;

    SELECT StockID, PartID, IsMain, CAST(PER_DAY * DMAX AS INT) AS NEW_MAX, CAST(PER_DAY * DMIN AS INT) AS NEW_MIN
    INTO #result FROM #per;

    BEGIN TRAN;
        UPDATE mp SET mp.MaxQuantity = r.NEW_MAX, mp.MinQuantity = r.NEW_MIN
        FROM Nexus.Parts mp JOIN #result r ON r.PartID = mp.PartID AND r.IsMain = 1;

        UPDATE ps SET ps.MaxQuantity = r.NEW_MAX, ps.MinQuantity = r.NEW_MIN, ps.UpdatedDate = GETDATE()
        FROM Nexus.PartStocks ps JOIN #result r ON r.StockID = ps.StockID AND r.PartID = ps.PartID AND r.IsMain = 0;

        IF @PtId IS NULL
        BEGIN
            UPDATE cs SET cs.LastCalc = GETDATE() FROM Nexus.MaxMinStockSettings cs JOIN #stk k ON k.StockID = cs.StockID;
            INSERT INTO Nexus.MaxMinStockSettings (StockID, FormulaID, AutoCalc, LastCalc, UpdatedBy, UpdatedDate)
            SELECT k.StockID, NULL, 0, GETDATE(), @UserId, GETDATE() FROM #stk k
            WHERE NOT EXISTS (SELECT 1 FROM Nexus.MaxMinStockSettings cs WHERE cs.StockID = k.StockID);
        END
    COMMIT;

    SELECT (SELECT COUNT(*) FROM #result) AS Updated,
           (SELECT COUNT(*) FROM #parts) - (SELECT COUNT(*) FROM #result) AS Skipped,
           (SELECT COUNT(*) FROM #stk) AS Stocks;
END
GO
-- Transfer from a non-main stock into the main stock.  @Qty NULL = transfer everything.
-- Result set: TransferID, Quantity, FromBalanceAfter, ToBalanceAfter.  Errors are raised with Thai messages.
CREATE   PROCEDURE Nexus.sp_Stock_Transfer
    @FromStkId  INT,
    @PtId       INT,
    @Qty        DECIMAL(18,3) = NULL,
    @UserId     VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @FromCode VARCHAR(30), @ToId INT, @ToCode VARCHAR(30), @PtCode VARCHAR(50);
    DECLARE @Bal DECIMAL(18,3), @Mode VARCHAR(10), @FromAfter DECIMAL(18,3), @ToAfter DECIMAL(18,3);

    SELECT @FromCode = StockCode FROM Nexus.Stocks WHERE StockID = @FromStkId AND IsMain = 0;
    SELECT @ToId = StockID, @ToCode = StockCode FROM Nexus.Stocks WHERE IsMain = 1;
    SELECT @PtCode = PartCode FROM Nexus.Parts WHERE PartID = @PtId;

    IF @FromCode IS NULL THROW 50001, N'ไม่พบคลังต้นทาง หรือคลังต้นทางเป็นคลังหลัก', 1;
    IF @ToId IS NULL     THROW 50002, N'ไม่พบคลังหลัก', 1;
    IF @PtCode IS NULL   THROW 50003, N'ไม่พบข้อมูลสินค้าในระบบ', 1;

    BEGIN TRAN;

    SELECT @Bal = Quantity FROM Nexus.PartStocks WITH (UPDLOCK, HOLDLOCK)
    WHERE StockID = @FromStkId AND PartID = @PtId;

    IF ISNULL(@Bal, 0) <= 0
    BEGIN
        ROLLBACK;
        THROW 50004, N'สินค้ารายการนี้ไม่มียอดคงเหลือในคลังต้นทาง', 1;
    END

    IF @Qty IS NULL SET @Qty = @Bal;
    SET @Mode = CASE WHEN @Qty = @Bal THEN 'ALL' ELSE 'PARTIAL' END;

    IF @Qty <= 0
    BEGIN
        ROLLBACK;
        THROW 50005, N'จำนวนที่โอนต้องมากกว่า 0', 1;
    END

    IF @Qty > @Bal
    BEGIN
        ROLLBACK;
        THROW 50006, N'จำนวนที่โอนมากกว่ายอดคงเหลือในคลังต้นทาง', 1;
    END

    UPDATE Nexus.PartStocks SET Quantity = Quantity - @Qty, UpdatedDate = GETDATE()
    WHERE StockID = @FromStkId AND PartID = @PtId;

    UPDATE Nexus.Parts SET StockQuantity = ISNULL(StockQuantity, 0) + @Qty WHERE PartID = @PtId;

    SELECT @FromAfter = Quantity FROM Nexus.PartStocks WHERE StockID = @FromStkId AND PartID = @PtId;
    SELECT @ToAfter = ISNULL(StockQuantity, 0) FROM Nexus.Parts WHERE PartID = @PtId;

    INSERT INTO Nexus.StockTransfers (FromStockID, FromStockCode, ToStockID, ToStockCode, PartID, PartCode,
                                  Quantity, TransferMode, FromBalanceAfter, ToBalanceAfter, UserID)
    VALUES (@FromStkId, @FromCode, @ToId, @ToCode, @PtId, @PtCode, @Qty, @Mode, @FromAfter, @ToAfter, @UserId);

    DECLARE @TrfId INT = SCOPE_IDENTITY();

    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES (@UserId, 'STOCK_TRANSFER',
            CONCAT('[', @Mode, '] ', @FromCode, ' -> ', @ToCode, ' | PD: ', @PtCode, ' | Quantity: ', @Qty,
                   ' | BAL ', @FromCode, ': ', @FromAfter, ' | BAL ', @ToCode, ': ', @ToAfter),
            @PtCode, GETDATE());

    COMMIT;

    SELECT @TrfId AS TransferID, @Qty AS Quantity, @Mode AS TransferMode, @FromAfter AS FromBalanceAfter, @ToAfter AS ToBalanceAfter;
END
GO
-- 3) Save / bump a typed value ----------------------------------------------------------------------------
CREATE   PROCEDURE Nexus.sp_PR_SaveLookup
    @Field VARCHAR(20),
    @Value NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    SET @Value = LTRIM(RTRIM(ISNULL(@Value, N'')));
    IF @Value = N'' RETURN;

    UPDATE Nexus.PRLookups SET UseCount = UseCount + 1, LastUsed = GETDATE()
    WHERE FieldName = @Field AND LookupValue = @Value;

    IF @@ROWCOUNT = 0
        INSERT INTO Nexus.PRLookups (FieldName, LookupValue) VALUES (@Field, @Value);
END
GO
-- Add quantity to a stock (non-main: creates the part row on first receive). Returns the new balance.
-- @Box: scan = +1 box / coil per label (NULL = box count follows Quantity / PACK SIZE)
CREATE   PROCEDURE Nexus.sp_Stock_AddQty
    @StkId  INT,
    @PtId   INT,
    @Qty    DECIMAL(18,3),
    @NewBal DECIMAL(18,3) OUTPUT,
    @Box    INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockID = @StkId AND IsMain = 1)
    BEGIN
        UPDATE Nexus.Parts SET StockQuantity = ISNULL(StockQuantity, 0) + @Qty,
               CoilQuantity = CASE WHEN @Box IS NOT NULL AND EXISTS (SELECT 1 FROM Nexus.Stocks WHERE StockID = @StkId AND CountCoil = 1)
                                   THEN CASE WHEN CoilQuantity + @Box < 0 THEN 0 ELSE CoilQuantity + @Box END ELSE CoilQuantity END
         WHERE PartID = @PtId;
        SELECT @NewBal = ISNULL(StockQuantity, 0) FROM Nexus.Parts WHERE PartID = @PtId;
        RETURN;
    END

    IF @Box IS NULL
        UPDATE Nexus.PartStocks WITH (UPDLOCK, HOLDLOCK)
           SET Quantity = Quantity + @Qty, UpdatedDate = GETDATE()
         WHERE StockID = @StkId AND PartID = @PtId;
    ELSE
        UPDATE Nexus.PartStocks WITH (UPDLOCK, HOLDLOCK)
           SET Quantity = Quantity + @Qty, BoxQuantity = CASE WHEN BoxQuantity + @Box < 0 THEN 0 ELSE BoxQuantity + @Box END, UpdatedDate = GETDATE()
         WHERE StockID = @StkId AND PartID = @PtId;

    IF @@ROWCOUNT = 0
        INSERT INTO Nexus.PartStocks (StockID, PartID, Quantity, BoxQuantity) VALUES (@StkId, @PtId, @Qty, CASE WHEN ISNULL(@Box, 0) > 0 THEN @Box ELSE 0 END);

    SELECT @NewBal = Quantity FROM Nexus.PartStocks WHERE StockID = @StkId AND PartID = @PtId;
END
GO
-- -----------------------------------------------------------------------------------------------------
-- 8) Stored procedures
-- -----------------------------------------------------------------------------------------------------

-- Give every user VIEW on one stock (called right after a stock is created)
CREATE   PROCEDURE Nexus.sp_Stock_GrantViewAll
    @StkId INT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @SysId VARCHAR(30) = (SELECT StockCode FROM Nexus.Stocks WHERE StockID = @StkId AND IsMain = 0);
    IF @SysId IS NULL RETURN;

    INSERT INTO Nexus.Permissions (UserID, SystemID, CanView, CanAdd, CanEdit, CanDelete, CanApprove)
    SELECT u.UserID, @SysId, 'Y', 'N', 'N', 'N', 'N'
    FROM Nexus.Users u
    WHERE NOT EXISTS (SELECT 1 FROM Nexus.Permissions p WHERE p.UserID = u.UserID AND p.SystemID = @SysId);

    -- user already had a row (e.g. re-created stock id) -> make sure VIEW is on
    UPDATE Nexus.Permissions SET CanView = 'Y' WHERE SystemID = @SysId AND ISNULL(CanView, 'N') <> 'Y';
    -- ADD / EDIT in a new stock are granted by an admin per person (section 16 permission model)
END
GO
-- Delete a stock and everything that belongs to it. Reason is mandatory and kept in Nexus.StockDeleteLogs.
-- Kept: Nexus.StockTransfers history (it also explains main-stock increases) and Nexus.SystemLogs.
CREATE   PROCEDURE Nexus.sp_Stock_Delete
    @StkId  INT,
    @Reason NVARCHAR(500),
    @UserId VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @Code VARCHAR(30), @Name NVARCHAR(100), @IsMain BIT, @Items INT, @Total DECIMAL(18,3);
    SELECT @Code = StockCode, @Name = StockName, @IsMain = IsMain FROM Nexus.Stocks WHERE StockID = @StkId;

    IF @Code IS NULL THROW 50011, N'ไม่พบคลังที่ต้องการลบ', 1;
    IF @IsMain = 1   THROW 50012, N'ไม่สามารถลบคลังหลักได้', 1;
    IF LEN(LTRIM(RTRIM(ISNULL(@Reason, N'')))) = 0 THROW 50013, N'กรุณาระบุเหตุผลในการลบคลัง', 1;

    SELECT @Items = COUNT(*), @Total = ISNULL(SUM(Quantity), 0) FROM Nexus.PartStocks WHERE StockID = @StkId;

    BEGIN TRAN;

    INSERT INTO Nexus.StockDeleteLogs (StockID, StockCode, StockName, ItemCount, TotalQuantity, Reason, UserID)
    VALUES (@StkId, @Code, @Name, @Items, @Total, LTRIM(RTRIM(@Reason)), @UserId);

    DELETE FROM Nexus.Permissions WHERE SystemID = @Code;
    DELETE FROM Nexus.ScanTransactions WHERE StockID = @StkId;
    DELETE FROM Nexus.Stocks WHERE StockID = @StkId;   -- cascades Nexus.PartStocks, Nexus.StockBarcodeFormats, Nexus.StockImports

    INSERT INTO Nexus.SystemLogs (UserID, ActionType, Description, Reference, LogDate)
    VALUES (@UserId, 'STOCK_DELETE',
            CONCAT(N'Deleted stock ', @Code, N' (', @Name, N') | Items: ', @Items, N' | Total qty: ', @Total,
                   N' | Reason: ', LTRIM(RTRIM(@Reason))),
            @Code, GETDATE());

    COMMIT;
END
GO
-- @StkId: one stock (NULL = all)
CREATE   PROCEDURE Nexus.sp_GetPRList
    @SearchText NVARCHAR(100) = '',
    @StkId INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET @SearchText = ISNULL(@SearchText, '');
    SELECT * FROM Nexus.vw_PRReady
    WHERE (@StkId IS NULL OR StockID = @StkId)
      AND (PRNumber LIKE '%' + @SearchText + '%'
       OR PartCode LIKE '%' + @SearchText + '%'
       OR Description LIKE '%' + @SearchText + '%'
       OR REQUESTER LIKE '%' + @SearchText + '%'
       OR RequestDepartment LIKE '%' + @SearchText + '%'
       OR Status LIKE '%' + @SearchText + '%')
    ORDER BY PRDate DESC, PRNumber DESC;   -- newest first
END
GO
-- -----------------------------------------------------------------------------------------------------
-- 11) Scan lookup: also by PART A / PART NO (like StorePC, so supplier labels that carry the Part A work)
-- -----------------------------------------------------------------------------------------------------
CREATE   PROCEDURE Nexus.sp_GetPartByScan
    @BarcodeInput NVARCHAR(200)
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @CleanInput NVARCHAR(200) = LTRIM(RTRIM(@BarcodeInput));

    SELECT TOP 1 PartID, PartCode, Description, StockQuantity, PackSize, Category, IsActive, ImageFileName
    FROM Nexus.Parts WITH (NOLOCK)
    WHERE IsActive = 1
      AND (   LTRIM(RTRIM(PartCode)) = @CleanInput
           OR LTRIM(RTRIM(QRCode)) = @CleanInput
           OR LTRIM(RTRIM(ISNULL(PartA, ''))) = @CleanInput
           OR LTRIM(RTRIM(ISNULL(PartNumber, ''))) = @CleanInput
           OR LTRIM(RTRIM(Description)) = @CleanInput)
    -- PD CODE first, then QR CODE, PART A, PART NO, name
    ORDER BY CASE WHEN LTRIM(RTRIM(PartCode)) = @CleanInput THEN 0
                  WHEN LTRIM(RTRIM(QRCode)) = @CleanInput THEN 1
                  WHEN LTRIM(RTRIM(ISNULL(PartA, ''))) = @CleanInput THEN 2
                  WHEN LTRIM(RTRIM(ISNULL(PartNumber, ''))) = @CleanInput THEN 3 ELSE 4 END, PartID;
END
GO
