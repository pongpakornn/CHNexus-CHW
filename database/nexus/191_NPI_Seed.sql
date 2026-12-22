-- ============================================================================
-- 191_NPI_Seed.sql : NPI - ค่าเริ่มต้น สัญลักษณ์สถานะ + รายการงานมาตรฐาน SPTT (CHR-Nexus only, add-only)
--   นนท์ ขอ: ใช้รายการงาน SPTT#1-#4 จาก SPTTWebApp.xlsm ของบริษัทพี่น้องเป็นแม่แบบ (สร้างโครงการใหม่ = คัดลอกงานชุดนี้)
--     และสัญลักษณ์ / สีสถานะ (ปรับได้ที่ NPI › SETUP)
--   เปลี่ยนอะไร: เพิ่มแถวใน NPI.StatusSymbols (5 แถว: เทาวงกลม / เขียววงกลม / เหลืองสามเหลี่ยม / แดงกากบาท / น้ำเงินข้าวหลามตัด)
--     และ NPI.TaskTemplates (142 งาน: SPTT#1 38 · #2 20 · #3 43 · #4 41) - ใส่เฉพาะแถวที่ยังไม่มี ไม่แก้แถวเดิม (ที่แก้บนหน้าจอแล้วไม่ถูกทับ)
--     ที่มา: database/nexus/npi_template.tsv (158 แถว) ทำความสะอาดแล้ว: ตัดแถวสูตร Excel (='[1]...'), ตัดแถวหัวข้อที่ไม่มีแผนก,
--     แถว "- X" (งานย่อย) = "<งานแม่> [X]" (ข้ามถ้ามีอยู่แล้ว), รวมงานซ้ำในขั้นเดียวกันแล้วรวมแผนก, แผนกเป็นรหัสมาตรฐาน
--     (Mkt. -> MKT, R&D -> RD, Prod. (Assy) -> ASSY)
--   วิธีใช้ซ้ำ: รันหลัง 190 กับ CHR-Nexus ได้ทุกเครื่อง (.56 และ local) รันซ้ำได้ (ซ้ำ = ไม่เพิ่มอะไร)
--            เพิ่มงานมาตรฐาน: เพิ่มบรรทัดใน VALUES (Stage, Section, SortNo, Title, Depts) แล้วรันใหม่ หรือแก้ที่หน้า SETUP
--            @Commit = 0 -> dry-run (ใส่แล้ว ROLLBACK แสดงจำนวน) · ตั้ง @Commit = 1 แล้วรันอีกครั้ง = ใส่จริง
--   Rollback: 191_NPI_Seed_rollback.sql (ลบเฉพาะแม่แบบที่ยังไม่ถูกใช้ในโครงการ + สัญลักษณ์)
-- ============================================================================
SET NOCOUNT ON; SET XACT_ABORT ON; SET QUOTED_IDENTIFIER ON; SET ANSI_NULLS ON; SET LOCK_TIMEOUT 5000;
GO
IF UPPER(DB_NAME()) NOT LIKE N'CHR-NEXUS%' OR OBJECT_ID(N'NPI.TaskTemplates', N'U') IS NULL OR OBJECT_ID(N'NPI.StatusSymbols', N'U') IS NULL
BEGIN RAISERROR(N'Run on a CHR-Nexus database after 190_NPI_Schema.sql - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
DECLARE @Commit BIT = 0;
DECLARE @sym INT, @tpl INT;
BEGIN TRAN;
INSERT INTO NPI.StatusSymbols (Code, Label, LabelTh, Shape, Color, SortNo, AtRiskDays, UpdatedBy)
SELECT v.Code, v.Label, v.LabelTh, v.Shape, v.Color, v.SortNo, v.AtRisk, N'script191'
FROM (VALUES
    ('NOT_STARTED', N'NOT STARTED', N'ยังไม่เริ่ม', 'CIRCLE',   '#94a3b8', 1, NULL),
    ('ON_TIME',     N'ON TIME',     N'ตรงเวลา',    'CIRCLE',   '#34a98f', 2, NULL),
    ('AT_RISK',     N'AT RISK',     N'เสี่ยง',      'TRIANGLE', '#f59e0b', 3, 7),
    ('DELAY',       N'DELAY',       N'ล่าช้า',      'CROSS',    '#e11d48', 4, NULL),
    ('COMPLETED',   N'COMPLETED',   N'เสร็จแล้ว',   'DIAMOND',  '#1e3a8a', 5, NULL)
) v (Code, Label, LabelTh, Shape, Color, SortNo, AtRisk)
WHERE NOT EXISTS (SELECT 1 FROM NPI.StatusSymbols s WHERE s.Code = v.Code);
SET @sym = @@ROWCOUNT;

INSERT INTO NPI.TaskTemplates (Stage, SectionName, SortNo, TaskTitle, Depts, CreatedBy, UpdatedBy)
SELECT v.Stage, v.Section, v.SortNo, v.Title, v.Depts, N'script191', N'script191'
FROM (VALUES
    (1, N'Feasibility production study', 10, N'Simultaneous Engineering Study Request (SESR)', N'PE,RD'),
    (1, N'Feasibility production study', 20, N'Design Study Request (DSR)', N'PE,RD'),
    (1, N'Feasibility production study', 30, N'Technical data for SE (Cad data, dwg, requirement)', N'RD'),
    (1, N'Feasibility production study', 40, N'Technical data for SE (Cad data, dwg, requirement) [Review cost]', N'MKT'),
    (1, N'Feasibility production study', 50, N'Technical data for SE (Cad data, dwg, requirement) [Review process]', N'RD'),
    (1, N'Feasibility production study', 60, N'Simulation forming result', N'RD'),
    (1, N'Feasibility production study', 70, N'Accuracy data c/o model', N'QC'),
    (1, N'Kick off and part preparation schedule', 80, N'Part List & Master Schedule', N'MKT'),
    (1, N'Kick off and part preparation schedule', 90, N'Part Over View', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 100, N'Tooling Order / LOI', N'MKT'),
    (1, N'Kick off and part preparation schedule', 110, N'Project Organize', N'MKT'),
    (1, N'Kick off and part preparation schedule', 120, N'Supply Chain', N'MKT'),
    (1, N'Kick off and part preparation schedule', 130, N'Production Preparation Schedule (PPS)', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 140, N'Tooling Progressive Report (TPR) [Die]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 150, N'Tooling Progressive Report (TPR) [Jig]', N'ENG'),
    (1, N'Kick off and part preparation schedule', 160, N'Tooling Chain Map [Die]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 170, N'Tooling Chain Map [Jig]', N'ENG'),
    (1, N'Kick off and part preparation schedule', 180, N'Tooling Making Capacity [Die]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 190, N'Tooling Making Capacity [Jig]', N'ENG'),
    (1, N'Kick off and part preparation schedule', 200, N'Casting Load Survey', N'DIE'),
    (1, N'Kick off and part preparation schedule', 210, N'Part Evaluation Status Sheet (PESS)', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 220, N'Part Change Point Management (CPM)', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 230, N'Production Process Confirmation Sheet (PPC)', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 240, N'Capacity Study Sheet', N'PE,PD,RD,PRESS,ASSY'),
    (1, N'Kick off and part preparation schedule', 250, N'Internal Project Kick Off', N'MKT,PE,RD'),
    (1, N'Kick off and part preparation schedule', 260, N'Technical Data Receive (CAD, R-Sheet, Dwg, TS)', N'MKT'),
    (1, N'Kick off and part preparation schedule', 270, N'Technical Data Review (CAD, R-Sheet, Dwg, TS) [Die review process]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 280, N'Technical Data Review (CAD, R-Sheet, Dwg, TS) [Jig Spec]', N'ENG'),
    (1, N'Kick off and part preparation schedule', 290, N'ECI History & Control List', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 300, N'Technical Material Making & Submit [Jig Spec]', N'ENG'),
    (1, N'Kick off and part preparation schedule', 310, N'Technical Material Making & Submit [Hinpyou (CF Concept)]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 320, N'Technical Material Making & Submit [Die Lay - Out]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 330, N'Technical Material Making & Submit [Process Sheet]', N'DIE'),
    (1, N'Kick off and part preparation schedule', 340, N'PFMEA', N'PE,RD'),
    (1, N'Kick off and part preparation schedule', 350, N'Project Review or Lesson Learned', N'RD'),
    (1, N'Kick off and part preparation schedule', 360, N'Line Lay - Out', N'ENG'),
    (1, N'Kick off and part preparation schedule', 370, N'Simulation Check List and Result', N'DIE'),
    (1, N'Kick off and part preparation schedule', 380, N'Material and Sub - Material Order & Progressive', N'MKT'),
    (2, N'Quality Readiness for Production', 10, N'Inspection Standard (from Approved PIS)', N'PE,RD'),
    (2, N'Quality Readiness for Production', 20, N'Checking Fixture approved, and meets latest ECI level', N'DIE'),
    (2, N'Quality Readiness for Production', 30, N'QA Network or FMEA', N'PE,RD'),
    (2, N'Quality Readiness for Production', 40, N'Process Flow Chart', N'PE,ENG,RD'),
    (2, N'Quality Readiness for Production', 50, N'Quality Control Process Chart (QCPC)', N'QC'),
    (2, N'Tooling and Equipment / Fixtures', 60, N'Tool matches latest ECI', N'PE,RD'),
    (2, N'Tooling and Equipment / Fixtures', 70, N'Required Checking Fixture complete & Approved', N'PE,RD'),
    (2, N'Tooling and Equipment / Fixtures', 80, N'Tool meets Quality requirements', N'PE,RD'),
    (2, N'Tooling and Equipment / Fixtures', 90, N'All required Stamping tools (including Blank die) complete', N'DIE'),
    (2, N'Tooling and Equipment / Fixtures', 100, N'All required additional tooling are completed (For support capacity)', N'DIE'),
    (2, N'Tooling and Equipment / Fixtures', 110, N'Tool Graining is complete', N'PE,RD'),
    (2, N'Tooling and Equipment / Fixtures', 120, N'Tool & Machine is in Mass Production location', N'DIE'),
    (2, N'Tooling and Equipment / Fixtures', 130, N'Tooling is Mass Production Capable', N'DIE,PRESS'),
    (2, N'Tooling and Equipment / Fixtures', 140, N'Tool change over / setup, Initial production procedure in place', N'PRESS'),
    (2, N'Tooling and Equipment / Fixtures', 150, N'Hand over to Plant / Production is complete.', N'DIE,ENG'),
    (2, N'Tooling and Equipment / Fixtures', 160, N'All Equipment matches latest ECI', N'PE,RD'),
    (2, N'Tooling and Equipment / Fixtures', 170, N'Jigs / Fixtures etc. tuned and meets Quality requirements', N'PE,ENG,RD'),
    (2, N'Tooling and Equipment / Fixtures', 180, N'All Equipment in Mass Production location', N'ENG'),
    (2, N'Tooling and Equipment / Fixtures', 190, N'Equipment is Mass Production Capable', N'ENG'),
    (2, N'Tooling and Equipment / Fixtures', 200, N'Jig, Equipment change over / setup, Initial production procedure in place', N'ENG,ASSY'),
    (3, N'Inspection planning', 10, N'Critical Inspection points identified and training plan set', N'QC'),
    (3, N'Inspection planning', 20, N'All Shifts / All Inspectors members trained', N'QC'),
    (3, N'Inspection planning', 30, N'Inpsectors skills matrix established & Up to date', N'QC'),
    (3, N'Inspection planning', 40, N'Inspector follow work instruction / adherence check in place', N'QC'),
    (3, N'Inspection planning', 50, N'Supervisors can identify abnormality to W.I / STDW', N'QC'),
    (3, N'Inspection planning', 60, N'Inspection Plan', N'QC'),
    (3, N'Inspection planning', 70, N'Checking system prevent defect flow-out for critical process ( Safety , Emission , Regulation , Rank A )', N'PE,RD'),
    (3, N'Inspection planning', 80, N'Clear Standardized Work for Inspection', N'QC'),
    (3, N'Inspection planning', 90, N'Inspection Equipment is available for Trial', N'QC'),
    (3, N'Inspection planning', 100, N'Have Inspector Identification process', N'QC'),
    (3, N'Inspection planning', 110, N'Color / Grain / Gross part control standard approval', N'QC'),
    (3, N'Inspection planning', 120, N'Boundary Sample Prepared, Visible with review schedule', N'QC'),
    (3, N'Inspection planning', 130, N'Incoming Inspection Plan (supplier parts & materials)', N'QC'),
    (3, N'Inspection planning', 140, N'Complete Final inspection sheet(Method,Man,Machine,Material)', N'QC'),
    (3, N'Part Evaluation (PESS)', 150, N'All Required Testing complete', N'QC,PE,RD'),
    (3, N'Part Evaluation (PESS)', 160, N'PESS Submission submitted to ICF and Designer', N'PE,RD'),
    (3, N'Part and Process Approval', 170, N'Part and Process Approval (TMT : PPAP/ STM : Approval Sheet)', N'PE,RD'),
    (3, N'Quality Assurance', 180, N'Daily Quality Management Established', N'QC'),
    (3, N'Quality Assurance', 190, N'Engineering Change Information (ECI) Control', N'QC'),
    (3, N'Quality Assurance', 200, N'Process Change Control', N'QC'),
    (3, N'Quality Assurance', 210, N'Customer Feedback process in place', N'QC'),
    (3, N'Quality Assurance', 220, N'Have Change Management Process', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 230, N'Critical Processes Identified', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 240, N'QA network evaluation of Critical process', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 250, N'Check Fixture Process confirmed - How to use', N'DIE,QC'),
    (3, N'Tooling and Equipment / Fixtures', 260, N'Check Fixture/Inspection equipment is completely hand over to Plant', N'DIE'),
    (3, N'Tooling and Equipment / Fixtures', 270, N'Inspection Equipment & Check Fixture Calibration & GRR study result', N'DIE'),
    (3, N'Tooling and Equipment / Fixtures', 280, N'Inspection Equipment&Check Fixture PM Schedule', N'PE,QA,RD'),
    (3, N'Tooling and Equipment / Fixtures', 290, N'Key Documents (STDW, Q Point) available at Prod''n Line', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 300, N'Part Sampling Frequency Established', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 310, N'Process capability (Cp, Cpk) confirmed for all process', N'PE,RD'),
    (3, N'Tooling and Equipment / Fixtures', 320, N'Pokayoke for critical process & operation Confirmed', N'ENG,ASSY,PD'),
    (3, N'Tooling and Equipment / Fixtures', 330, N'Abnormal Handling procedure in place', N'PD,PRESS,ASSY,QC,PC'),
    (3, N'Tooling and Equipment / Fixtures', 340, N'Working area has concern sheet to record abnormality', N'PD,PRESS,ASSY,QC,PC'),
    (3, N'Tooling and Equipment / Fixtures', 350, N'Complete Abnormal part handling confirmation sheet', N'PD,PRESS,ASSY,QC,PC'),
    (3, N'Tooling and Equipment / Fixtures', 360, N'Backup Procedure and plan in place', N'MKT'),
    (3, N'Tooling and Equipment / Fixtures', 370, N'Have defect part tracability process', N'ASSY'),
    (3, N'Tooling and Equipment / Fixtures', 380, N'Daily Asakai for Quality Problems', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 390, N'Standardised Defect analysis Method', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 400, N'Clear Problem Handling / Correction Cycle (i.e. PDCA)', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 410, N'Scrap Handling Procedure', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 420, N'Rework / Sort Handling Procedure with Quarantine Area', N'QC'),
    (3, N'Tooling and Equipment / Fixtures', 430, N'Problem visualised / reported', N'QC,PD,PRESS'),
    (4, N'Capacity & Operational readiness', 10, N'Tier2+ Receiving store of raw material / components is fixed location', N'PC'),
    (4, N'Capacity & Operational readiness', 20, N'Tier 2+ WIP parts locations b/w processes confirmed', N'PC'),
    (4, N'Capacity & Operational readiness', 30, N'FG store of Tier2+ has fixed location', N'PC'),
    (4, N'Capacity & Operational readiness', 40, N'Tier 2 + Capacity confirmed', N'PC'),
    (4, N'Capacity & Operational readiness', 50, N'Raw Materials and Tier 2+ parts ordered for each milestone.', N'PC'),
    (4, N'Capacity & Operational readiness', 60, N'Tooling / Production equipment safe from Hazard', N'PD'),
    (4, N'Capacity & Operational readiness', 70, N'All operators equipped with required PPE', N'PD'),
    (4, N'Capacity & Operational readiness', 80, N'Work Instruction includes Safety Key Point and PPE std', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Capacity & Operational readiness', 90, N'Receiving store is fixed location with Max / Min levels', N'PC'),
    (4, N'Capacity & Operational readiness', 100, N'WIP part locations between processes confirmed', N'PC'),
    (4, N'Capacity & Operational readiness', 110, N'Material conveyance and flow method established refer MIFC', N'PC'),
    (4, N'Capacity & Operational readiness', 120, N'Raw Material / component FIFO process confirmed', N'PC'),
    (4, N'Capacity & Operational readiness', 130, N'All work instructions include approved packaging', N'PC'),
    (4, N'Capacity & Operational readiness', 140, N'All Internal Packaging / Dunnage prepared', N'PC'),
    (4, N'Capacity & Operational readiness', 150, N'All External Returnable Packaging / Dunnage prepared', N'PC'),
    (4, N'Capacity & Operational readiness', 160, N'Production Plan of each milestone is developed', N'PC'),
    (4, N'Capacity & Operational readiness', 170, N'Finished goods store has fixed location and max/min level in place', N'PC'),
    (4, N'Capacity & Operational readiness', 180, N'Final inspection within Cycle time', N'QC'),
    (4, N'Capacity & Operational readiness', 190, N'Clear Standardized Work for Quality Gate / Dock audit', N'QC'),
    (4, N'Capacity & Operational readiness', 200, N'Photo Identification for new part in work instruction', N'QC'),
    (4, N'Capacity & Operational readiness', 210, N'3 Points check in place (K/Ban=Supplier tag, Actual part, Qty)', N'QC'),
    (4, N'Employment and Training', 220, N'Required Labour confirmed', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 230, N'Actual hiring confirmed to plan', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 240, N'New member Induction completed (Safety training / PPE)', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 250, N'Required Inspection Labour confirmed', N'QC'),
    (4, N'Employment and Training', 260, N'Operator Training plan established for new process', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 270, N'Supervisory / Management skills are trained for Supervisor / Line leader', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 280, N'All Shifts / All Team Members trained', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Employment and Training', 290, N'Skills matrix established & Up to date', N'PD,QC,PRESS,PC,ASSY'),
    (4, N'Other', 300, N'Maintenance procedure / Frequency Confirmed', N'MT,PRESS'),
    (4, N'Other', 310, N'Tracking procedure in place', N'MT,PRESS'),
    (4, N'Other', 320, N'Maintenance members trained on new equipment', N'MT,PRESS'),
    (4, N'Other', 330, N'Spare parts identified and available', N'MT,PRESS'),
    (4, N'Production Process and Process Documentation', 340, N'Clear Work instruction complete & Approved', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 350, N'Work Instruction visualized at process', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 360, N'Operators follow work instruction / adherence check in place', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 370, N'Supervisors can identify abnormality to W.I / STDW', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 380, N'Critical process clearly identified', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 390, N'Document is complete and available line side', N'PD'),
    (4, N'Production Process and Process Documentation', 400, N'Actual operating condition within parameter range', N'PD,PRESS,ASSY,QC,PC'),
    (4, N'Production Process and Process Documentation', 410, N'Line balance plan drafted', N'ENG')
) v (Stage, Section, SortNo, Title, Depts)
WHERE NOT EXISTS (SELECT 1 FROM NPI.TaskTemplates t WHERE t.Stage = v.Stage AND t.TaskTitle = v.Title);
SET @tpl = @@ROWCOUNT;

SELECT @sym AS symbols_added, (SELECT COUNT(*) FROM NPI.StatusSymbols) AS symbols_total,
       @tpl AS templates_added, (SELECT COUNT(*) FROM NPI.TaskTemplates) AS templates_total;
SELECT Stage, COUNT(*) AS templates FROM NPI.TaskTemplates GROUP BY Stage ORDER BY Stage;
IF @Commit = 1 BEGIN COMMIT; PRINT N'191 COMMITTED: NPI symbols + SPTT template ready'; END
ELSE BEGIN ROLLBACK; PRINT N'191 DRY-RUN - rolled back (set @Commit = 1 to apply)'; END
GO
SET NOEXEC OFF;
GO
