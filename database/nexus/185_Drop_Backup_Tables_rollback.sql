-- ============================================================================
-- 185_Drop_Backup_Tables_rollback.sql : ย้อนกลับการลบตาราง Bak_ (สคริปต์ 185)
--   DROP TABLE สร้างคืนจากสคริปต์ไม่ได้ เพราะข้อมูลในตารางหายไปแล้ว
--   ถ้าต้องการตาราง Bak_ คืนจริง:
--     1. RESTORE full backup รายคืนของ CHR-Nexus (ก่อนวันที่รันสคริปต์ 185) เป็นฐานชื่อใหม่ เช่น CHR-Nexus_Restore (ห้ามทับฐานจริง)
--     2. SELECT * INTO [CHR-Nexus].<Schema>.<Bak_ตาราง> FROM [CHR-Nexus_Restore].<Schema>.<Bak_ตาราง> ทีละตารางที่ต้องการ
--     3. DROP DATABASE [CHR-Nexus_Restore] เมื่อเสร็จ
--   ฐาน Local ไม่มี backup: ตาราง Bak_ ที่ลบไปกู้ไม่ได้ (เป็นสำเนาเทสเท่านั้น)
-- ============================================================================
PRINT N'Nothing to run - see the steps in the header (restore from the nightly full backup).';
