-- 02 — SELECT ดูข้อมูลทุกตาราง (MySQL db_fis_oee_v20_std_mold_single_demo, 26 ตาราง)
-- อ่านอย่างเดียว ปลอดภัยกับระบบต้นทาง | ปรับ LIMIT ได้ | วางใน HeidiSQL/DBeaver/mysql.exe
USE db_fis_oee_v20_std_mold_single_demo;

SELECT COUNT(*) AS `actual_hr_data_rows` FROM `actual_hr_data`;
SELECT * FROM `actual_hr_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `bk_data_rows` FROM `bk_data`;
SELECT * FROM `bk_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `hold_data_rows` FROM `hold_data`;
SELECT * FROM `hold_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `image_map_rows` FROM `image_map`;
SELECT * FROM `image_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `jb_data_rows` FROM `jb_data`;
SELECT * FROM `jb_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `jb_map_rows` FROM `jb_map`;
SELECT * FROM `jb_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `lt_data_rows` FROM `lt_data`;
SELECT * FROM `lt_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `nc_data_rows` FROM `nc_data`;
SELECT * FROM `nc_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `ng_data_rows` FROM `ng_data`;
SELECT * FROM `ng_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `ng_map_rows` FROM `ng_map`;
SELECT * FROM `ng_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `op_data_rows` FROM `op_data`;
SELECT * FROM `op_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `op_jb_data_rows` FROM `op_jb_data`;
SELECT * FROM `op_jb_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `op_map_rows` FROM `op_map`;
SELECT * FROM `op_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `part_map_rows` FROM `part_map`;
SELECT * FROM `part_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `process_map_rows` FROM `process_map`;
SELECT * FROM `process_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `shift_oee_all_data_rows` FROM `shift_oee_all_data`;
SELECT * FROM `shift_oee_all_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `shift_oee_data_rows` FROM `shift_oee_data`;
SELECT * FROM `shift_oee_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `status_data_rows` FROM `status_data`;
SELECT * FROM `status_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `status_data_temp_rows` FROM `status_data_temp`;
SELECT * FROM `status_data_temp` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `stop_by_day_data_rows` FROM `stop_by_day_data`;
SELECT * FROM `stop_by_day_data` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `stop_map_rows` FROM `stop_map`;
SELECT * FROM `stop_map` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `sys_client_rows` FROM `sys_client`;
SELECT * FROM `sys_client` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `sys_sci_rows` FROM `sys_sci`;
SELECT * FROM `sys_sci` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `sys_status_rows` FROM `sys_status`;
SELECT * FROM `sys_status` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `sys_tcp_rows` FROM `sys_tcp`;
SELECT * FROM `sys_tcp` ORDER BY 1 DESC LIMIT 100;

SELECT COUNT(*) AS `unc_data_rows` FROM `unc_data`;
SELECT * FROM `unc_data` ORDER BY 1 DESC LIMIT 100;
