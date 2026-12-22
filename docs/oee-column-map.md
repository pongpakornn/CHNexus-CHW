# OEE column map (CHR-OEE dbo.* -> CHR-Nexus OEE.*)

สคริปต์ `database/nexus/186_OEE_Into_Nexus_Schema.sql` (slice 1) · นนท์ ตรวจรายการนี้ก่อนรันจริง

- ชื่อตาราง = ชื่อเดิมแบบ PascalCase (นนท์ เลือกข้อ ก. `OEE.StatusData`) · คอลัมน์ PascalCase ไม่มีขีดล่าง
- SURE = ความหมายยืนยันจากโค้ดที่อ่าน (`OeeAnalyticsService*.cs`) / ชื่อชัด · UNSURE = ยังไม่รู้ความหมายจริง ใช้ชื่อเดิมแบบ PascalCase ไว้ก่อน (188 คอลัมน์)
- รวม 558 คอลัมน์ต้นทาง (ไม่นับ `SyncedAt` = คอลัมน์ของเราเอง เก็บชื่อเดิม) · ทุกแถวอยู่ใน `OEE.ColumnMaps`
- ตารางเพิ่ม: `OEE.SyncStates` (แทน `dbo.SyncState`), `OEE.Notices` (เหมือนเดิม), `OEE.ColumnMaps`

## OEE.ActualHrData  (dbo.actual_hr_data) - ยอดผลิตจริง / แผน รายชั่วโมงต่อกะ

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| T1 | T1 | ยอดจริงชั่วโมงที่ 1 ของกะ | SURE |
| T2 | T2 | ยอดจริงชั่วโมงที่ 2 ของกะ | SURE |
| T3 | T3 | ยอดจริงชั่วโมงที่ 3 ของกะ | SURE |
| T4 | T4 | ยอดจริงชั่วโมงที่ 4 ของกะ | SURE |
| T5 | T5 | ยอดจริงชั่วโมงที่ 5 ของกะ | SURE |
| T6 | T6 | ยอดจริงชั่วโมงที่ 6 ของกะ | SURE |
| T7 | T7 | ยอดจริงชั่วโมงที่ 7 ของกะ | SURE |
| T8 | T8 | ยอดจริงชั่วโมงที่ 8 ของกะ | SURE |
| T9 | T9 | ยอดจริงชั่วโมงที่ 9 ของกะ | SURE |
| T10 | T10 | ยอดจริงชั่วโมงที่ 10 ของกะ | SURE |
| T11 | T11 | ยอดจริงชั่วโมงที่ 11 ของกะ | SURE |
| T12 | T12 | ยอดจริงชั่วโมงที่ 12 ของกะ | SURE |
| T13 | T13 | ยอดจริงชั่วโมงที่ 13 ของกะ | SURE |
| TP1 | TP1 | แผนชั่วโมงที่ 1 ของกะ | SURE |
| TP2 | TP2 | แผนชั่วโมงที่ 2 ของกะ | SURE |
| TP3 | TP3 | แผนชั่วโมงที่ 3 ของกะ | SURE |
| TP4 | TP4 | แผนชั่วโมงที่ 4 ของกะ | SURE |
| TP5 | TP5 | แผนชั่วโมงที่ 5 ของกะ | SURE |
| TP6 | TP6 | แผนชั่วโมงที่ 6 ของกะ | SURE |
| TP7 | TP7 | แผนชั่วโมงที่ 7 ของกะ | SURE |
| TP8 | TP8 | แผนชั่วโมงที่ 8 ของกะ | SURE |
| TP9 | TP9 | แผนชั่วโมงที่ 9 ของกะ | SURE |
| TP10 | TP10 | แผนชั่วโมงที่ 10 ของกะ | SURE |
| TP11 | TP11 | แผนชั่วโมงที่ 11 ของกะ | SURE |
| TP12 | TP12 | แผนชั่วโมงที่ 12 ของกะ | SURE |
| TP13 | TP13 | แผนชั่วโมงที่ 13 ของกะ | SURE |

## OEE.BkData  (dbo.bk_data) - ตารางเวลาพักของเครื่อง (นาทีหลังเที่ยงคืน)

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| BK | BreakNo | ลำดับช่วงพัก ? (ไม่ยืนยัน) | UNSURE |
| START_BREAK | BreakStart | เริ่มพัก (นาทีหลังเที่ยงคืน) | SURE |
| STOP_BREAK | BreakEnd | จบพัก (นาทีหลังเที่ยงคืน) | SURE |
| BK_ON | BreakOn | 1 = ใช้ช่วงพักนี้ | SURE |

## OEE.HoldData  (dbo.hold_data) - บันทึก HOLD งาน

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| PROCESS | Process | Process | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_ORDER | LotOrder | เลข LOT | SURE |
| QTY | Qty | จำนวน | SURE |

## OEE.ImageMap  (dbo.image_map) - รูปภาพของ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| IMAGE_LOAD | Image | ไฟล์รูป | SURE |
| IMAGE_LOAD2 | Image2 | ไฟล์รูป 2 | SURE |

## OEE.JbData  (dbo.jb_data) - บันทึกงาน (W/O) ต่อเครื่อง

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| PART_NUMBER | PartNo | รหัสชิ้นงาน | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TIME_BK | BreakTime | เวลาพักในช่วงนี้ (หน่วยยังไม่ยืนยัน) | UNSURE |
| TARGET | Target | เป้า (ชิ้น) | SURE |
| ACTUAL | Actual | ยอดจริง (ชิ้น) | SURE |
| NG | Ng | ของเสีย (ชิ้น) | SURE |
| NG_NEW | NgNew | NG รุ่นใหม่ของ FiSMaC (ไม่รู้ความต่าง) | UNSURE |
| OK_NEW | OkNew | OK รุ่นใหม่ของ FiSMaC (ไม่รู้ความต่าง) | UNSURE |
| CT | CycleTime | CT ต่อ STROKE หน่วย 1/100 วินาที | SURE |
| LOT | Lot | ขนาด LOT ? (ไม่ยืนยัน) | UNSURE |
| P_HOLD | PHold | ยอด HOLD ? (ไม่ยืนยัน) | UNSURE |
| T_T0 | TT0 | ช่อง T_T0 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T1 | TT1 | ช่อง T_T1 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T2 | TT2 | ช่อง T_T2 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T3 | TT3 | ช่อง T_T3 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T4 | TT4 | ช่อง T_T4 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T5 | TT5 | ช่อง T_T5 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T6 | TT6 | ช่อง T_T6 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T7 | TT7 | ช่อง T_T7 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T8 | TT8 | ช่อง T_T8 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T9 | TT9 | ช่อง T_T9 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T10 | TT10 | ช่อง T_T10 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T11 | TT11 | ช่อง T_T11 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T12 | TT12 | ช่อง T_T12 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T13 | TT13 | ช่อง T_T13 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T14 | TT14 | ช่อง T_T14 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T15 | TT15 | ช่อง T_T15 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T16 | TT16 | ช่อง T_T16 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T17 | TT17 | ช่อง T_T17 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T18 | TT18 | ช่อง T_T18 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| NG1 | Ng1 | ช่อง NG 1 ? (ไม่ยืนยัน) | UNSURE |
| NG2 | Ng2 | ช่อง NG 2 ? (ไม่ยืนยัน) | UNSURE |
| NG3 | Ng3 | ช่อง NG 3 ? (ไม่ยืนยัน) | UNSURE |
| NG4 | Ng4 | ช่อง NG 4 ? (ไม่ยืนยัน) | UNSURE |
| NG5 | Ng5 | ช่อง NG 5 ? (ไม่ยืนยัน) | UNSURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| JOB_STATUS | JobStatus | สถานะงาน | SURE |
| LINE_NAME | LineName | ชื่อไลน์ | SURE |

## OEE.JbMap  (dbo.jb_map) - รหัสงาน (master)

| source | new | ความหมาย | |
|---|---|---|---|
| ID | ID | รหัสแถว (key) | SURE |
| CODE | Code | รหัส | SURE |
| DESC | Description | คำอธิบาย | SURE |

## OEE.LtData  (dbo.lt_data) - บันทึก LOT ต่อเครื่อง

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_ORDER | LotOrder | เลข LOT | SURE |
| PART_NUMBER | PartNo | รหัสชิ้นงาน | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TIME_BK | BreakTime | เวลาพักในช่วงนี้ (หน่วยยังไม่ยืนยัน) | UNSURE |
| TARGET | Target | เป้า (ชิ้น) | SURE |
| ACTUAL | Actual | ยอดจริง (ชิ้น) | SURE |
| NG | Ng | ของเสีย (ชิ้น) | SURE |
| LOT | Lot | ขนาด LOT ? (ไม่ยืนยัน) | UNSURE |
| P_HOLD | PHold | ยอด HOLD ? (ไม่ยืนยัน) | UNSURE |
| T_T0 | TT0 | ช่อง T_T0 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T1 | TT1 | ช่อง T_T1 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T2 | TT2 | ช่อง T_T2 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T3 | TT3 | ช่อง T_T3 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T4 | TT4 | ช่อง T_T4 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T5 | TT5 | ช่อง T_T5 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T6 | TT6 | ช่อง T_T6 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T7 | TT7 | ช่อง T_T7 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T8 | TT8 | ช่อง T_T8 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T9 | TT9 | ช่อง T_T9 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T10 | TT10 | ช่อง T_T10 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T11 | TT11 | ช่อง T_T11 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T12 | TT12 | ช่อง T_T12 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T13 | TT13 | ช่อง T_T13 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T14 | TT14 | ช่อง T_T14 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T15 | TT15 | ช่อง T_T15 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T16 | TT16 | ช่อง T_T16 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T17 | TT17 | ช่อง T_T17 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T18 | TT18 | ช่อง T_T18 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| NG1 | Ng1 | ช่อง NG 1 ? (ไม่ยืนยัน) | UNSURE |
| NG2 | Ng2 | ช่อง NG 2 ? (ไม่ยืนยัน) | UNSURE |
| NG3 | Ng3 | ช่อง NG 3 ? (ไม่ยืนยัน) | UNSURE |
| NG4 | Ng4 | ช่อง NG 4 ? (ไม่ยืนยัน) | UNSURE |
| NG5 | Ng5 | ช่อง NG 5 ? (ไม่ยืนยัน) | UNSURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |

## OEE.NcData  (dbo.nc_data) - บันทึก NC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| PROCESS | Process | Process | SURE |
| PROCESS_DETAIL | ProcessDetail | รายละเอียด Process | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_ORDER | LotOrder | เลข LOT | SURE |
| NC_CODE | NcCode | รหัส NC | SURE |
| NC_DETAIL | NcDetail | รายละเอียด NC | SURE |
| NC_QTY | NcQty | จำนวน NC | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |

## OEE.NgData  (dbo.ng_data) - บันทึกของเสีย NG

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| PROCESS | Process | Process | SURE |
| PROCESS_DETAIL | ProcessDetail | รายละเอียด Process | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_ORDER | LotOrder | เลข LOT | SURE |
| NG_CODE | NgCode | รหัส NG | SURE |
| NG_DETAIL | NgDetail | รายละเอียด NG | SURE |
| NG_QTY | NgQty | จำนวน NG | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| STOP_CODE | StopCode | รหัสหยุดเครื่อง (stop_map) | SURE |
| STOP_SUB_CODE | StopSubCode | รหัสเหตุผลย่อย | SURE |
| LINE_NAME | LineName | ชื่อไลน์ | SURE |
| LINE_INDEX | LineIndex | ลำดับไลน์ | UNSURE |

## OEE.NgMap  (dbo.ng_map) - รหัส NG (master)

| source | new | ความหมาย | |
|---|---|---|---|
| ID | ID | รหัสแถว (key) | SURE |
| CODE | Code | รหัส | SURE |
| DESC | Description | คำอธิบาย | SURE |
| INDEX_REPORT | IndexReport | ลำดับในรายงาน ? | UNSURE |

## OEE.OpData  (dbo.op_data) - บันทึกพนักงานเข้า / ออกเครื่อง

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| STOP_USER | StopUser | พนักงานที่บันทึก | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| STATUS | StatusCode | รหัสสถานะ | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |

## OEE.OpJbData  (dbo.op_jb_data) - บันทึกพนักงานต่องาน

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| STOP_USER | StopUser | พนักงานที่บันทึก | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| STATUS | StatusCode | รหัสสถานะ | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_NUMBER | LotNo | เลข LOT | SURE |
| PART_NUMBER | PartNo | รหัสชิ้นงาน | SURE |
| ACTUAL_IN | ActualIn | ยอดเข้า | UNSURE |
| ACTUAL_OUT | ActualOut | ยอดออก | UNSURE |

## OEE.OpMap  (dbo.op_map) - รหัสพนักงาน / OP (master)

| source | new | ความหมาย | |
|---|---|---|---|
| ID | ID | รหัสแถว (key) | SURE |
| CODE | Code | รหัส | SURE |
| DESC | Description | คำอธิบาย | SURE |

## OEE.PartMap  (dbo.part_map) - รหัสชิ้นงาน (master)

| source | new | ความหมาย | |
|---|---|---|---|
| ID | ID | รหัสแถว (key) | SURE |
| CODE | Code | รหัส | SURE |
| DESC | Description | คำอธิบาย | SURE |

## OEE.ProcessMap  (dbo.process_map) - รหัส Process (master)

| source | new | ความหมาย | |
|---|---|---|---|
| ID | ID | รหัสแถว (key) | SURE |
| CODE | Code | รหัส | SURE |
| DESC | Description | คำอธิบาย | SURE |

## OEE.ShiftOeeAllData  (dbo.shift_oee_all_data) - ผล OEE ต่อกะ แยกตามงาน

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TOTAL_TIME | TotalTime | เวลารวม | SURE |
| RUN_TIME | RunTime | เวลาเดิน | SURE |
| PLAN_CT | PlanCycleTime | CT ตามแผน | SURE |
| ACTUAL | Actual | ยอดจริง (ชิ้น) | SURE |
| OK_DATA | OkQty | ของดี (ชิ้น) | SURE |
| NG | Ng | ของเสีย (ชิ้น) | SURE |
| NC | Nc | NC (ชิ้น) | SURE |
| AVA | Availability | A ของ OEE | SURE |
| PFM | Performance | P ของ OEE | SURE |
| QUA | Quality | Q ของ OEE | SURE |
| OEE | Oee | OEE | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| MODEL | Model | รุ่น | SURE |
| PART_NO | PartNo | รหัสชิ้นงาน | SURE |
| PART_NAME | PartName | ชื่อชิ้นงาน | SURE |
| JOB_START_TIME | JobStartTime | เวลาเริ่มงาน | SURE |
| CYCLE_TIME | CycleTime | CT ต่อ STROKE หน่วย 1/100 วินาที | SURE |
| GRAVITY | PcsPerStroke | ชิ้นต่อ STROKE ของงาน | SURE |
| JOB_TARGET | JobTarget | เป้าของงาน | SURE |
| JOB_ACTUAL | JobActual | ยอดจริงของงาน | SURE |
| JOB_NG | JobNg | NG ของงาน | SURE |
| JOB_NC | JobNc | NC ของงาน | SURE |
| LOT_NO | LotNo | เลข LOT | SURE |
| OPERATER | Operator | พนักงาน | SURE |
| LOT_START_TIME | LotStartTime | เวลาเริ่ม LOT | SURE |
| LOT_TARGET | LotTarget | เป้า LOT | SURE |
| LOT_ACTUAL | LotActual | ยอดจริง LOT | SURE |
| LOT_NG | LotNg | NG ของ LOT | SURE |
| LOT_NC | LotNc | NC ของ LOT | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| PLAN_RT | PlanRunTime | เวลาเดินตามแผน ? (ไม่ยืนยัน) | UNSURE |
| OVERTIME | Overtime | OT | SURE |
| TARGET | Target | เป้า (ชิ้น) | SURE |

## OEE.ShiftOeeData  (dbo.shift_oee_data) - ผล OEE ต่อกะ ต่อเครื่อง

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TOTAL_TIME | TotalTime | เวลารวม | SURE |
| RUN_TIME | RunTime | เวลาเดิน | SURE |
| PLAN_CT | PlanCycleTime | CT ตามแผน | SURE |
| ACTUAL | Actual | ยอดจริง (ชิ้น) | SURE |
| OK_DATA | OkQty | ของดี (ชิ้น) | SURE |
| NG | Ng | ของเสีย (ชิ้น) | SURE |
| HOLD | Hold | ยอด HOLD | SURE |
| UNHOLD | Unhold | ยอดปลด HOLD | SURE |
| AVA | Availability | A ของ OEE | SURE |
| PFM | Performance | P ของ OEE | SURE |
| QUA | Quality | Q ของ OEE | SURE |
| OEE | Oee | OEE | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| PLAN_RT | PlanRunTime | เวลาเดินตามแผน ? (ไม่ยืนยัน) | UNSURE |
| OVERTIME | Overtime | OT | SURE |
| TARGET | Target | เป้า (ชิ้น) | SURE |

## OEE.StatusData  (dbo.status_data) - สถานะเครื่อง (RUN / STOP) ที่จบแล้ว 1 แถวต่อช่วง

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TIME_BK | BreakTime | เวลาพักในช่วงนี้ (หน่วยยังไม่ยืนยัน) | UNSURE |
| STOP_CODE | StopCode | รหัสหยุดเครื่อง (stop_map) | SURE |
| STOP_SUB_CODE | StopSubCode | รหัสเหตุผลย่อย | SURE |
| STOP_SUB_CODEX | StopSubCodeX | รหัสเหตุผลย่อยเพิ่ม (ไม่รู้ความหมาย) | UNSURE |
| STOP_USER | StopUser | พนักงานที่บันทึก | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_NUMBER | LotNo | เลข LOT | SURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |
| RP_NAME | RpName | ชื่อผู้ซ่อม / ผู้รายงาน ? (ไม่ยืนยัน) | UNSURE |
| START_TIME_RP | RpStartTime | เวลาเริ่ม RP ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_1 | RpCase1 | ช่องเหตุ RP 1 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_2 | RpCase2 | ช่องเหตุ RP 2 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_3 | RpCase3 | ช่องเหตุ RP 3 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_4 | RpCase4 | ช่องเหตุ RP 4 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_5 | RpCase5 | ช่องเหตุ RP 5 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_6 | RpCase6 | ช่องเหตุ RP 6 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_7 | RpCase7 | ช่องเหตุ RP 7 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_8 | RpCase8 | ช่องเหตุ RP 8 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_9 | RpCase9 | ช่องเหตุ RP 9 ? (ไม่ยืนยัน) | UNSURE |
| RP_CASE_10 | RpCase10 | ช่องเหตุ RP 10 ? (ไม่ยืนยัน) | UNSURE |
| LINE_NAME | LineName | ชื่อไลน์ | SURE |

## OEE.StatusDataTemp  (dbo.status_data_temp) - สถานะเครื่องชั่วคราวของ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| TIME_BK | BreakTime | เวลาพักในช่วงนี้ (หน่วยยังไม่ยืนยัน) | UNSURE |
| STOP_CODE | StopCode | รหัสหยุดเครื่อง (stop_map) | SURE |
| STOP_SUB_CODE | StopSubCode | รหัสเหตุผลย่อย | SURE |
| STOP_SUB_CODEX | StopSubCodeX | รหัสเหตุผลย่อยเพิ่ม (ไม่รู้ความหมาย) | UNSURE |
| STOP_USER | StopUser | พนักงานที่บันทึก | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_NUMBER | LotNo | เลข LOT | SURE |

## OEE.StopByDayData  (dbo.stop_by_day_data) - เวลาหยุดรายวันแยกรหัส

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| TIME_END | EndTime | เวลาจบ | SURE |
| T_T0 | TT0 | ช่อง T_T0 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T1 | TT1 | ช่อง T_T1 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T2 | TT2 | ช่อง T_T2 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T3 | TT3 | ช่อง T_T3 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T4 | TT4 | ช่อง T_T4 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T5 | TT5 | ช่อง T_T5 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T6 | TT6 | ช่อง T_T6 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T7 | TT7 | ช่อง T_T7 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T8 | TT8 | ช่อง T_T8 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T9 | TT9 | ช่อง T_T9 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T10 | TT10 | ช่อง T_T10 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T11 | TT11 | ช่อง T_T11 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T12 | TT12 | ช่อง T_T12 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T13 | TT13 | ช่อง T_T13 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T14 | TT14 | ช่อง T_T14 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T15 | TT15 | ช่อง T_T15 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T16 | TT16 | ช่อง T_T16 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T17 | TT17 | ช่อง T_T17 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| T_T18 | TT18 | ช่อง T_T18 (เวลาสะสมแยกรหัส ? ไม่ยืนยัน) | UNSURE |
| PDT_SHIFT | ProductionShift | กะของ FiSMaC (ค่าของแต่ละกะยังไม่ยืนยัน) | SURE |
| PDT_DATE | ProductionDate | วันผลิต (กะดึกนับเป็นวันที่เริ่ม) | SURE |

## OEE.StopMap  (dbo.stop_map) - รหัสหยุดเครื่อง + สี + เหตุผลย่อย (master)

| source | new | ความหมาย | |
|---|---|---|---|
| CODE | Code | รหัส | SURE |
| DESC_FULL | DescFull | ชื่อเต็มของรหัสหยุด | SURE |
| DESC_SHOT | DescShort | ชื่อย่อของรหัสหยุด | SURE |
| COLOR_ON | ColorOn | สีสถานะ (ใช้เป็นสีหยุดเครื่อง) | SURE |
| COLOR_OFF | ColorOff | สีตอนปิด | UNSURE |
| COLOR_TEXT | ColorText | สีตัวอักษร | UNSURE |
| DESC_SUB1 | DescSub1 | ชื่อเหตุผลย่อย 1 | SURE |
| DESC_SUB2 | DescSub2 | ชื่อเหตุผลย่อย 2 | SURE |
| DESC_SUB3 | DescSub3 | ชื่อเหตุผลย่อย 3 | SURE |
| DESC_SUB4 | DescSub4 | ชื่อเหตุผลย่อย 4 | SURE |
| DESC_SUB5 | DescSub5 | ชื่อเหตุผลย่อย 5 | SURE |
| DESC_SUB6 | DescSub6 | ชื่อเหตุผลย่อย 6 | SURE |
| DESC_SUB7 | DescSub7 | ชื่อเหตุผลย่อย 7 | SURE |
| DESC_SUB8 | DescSub8 | ชื่อเหตุผลย่อย 8 | SURE |
| DESC_SUB9 | DescSub9 | ชื่อเหตุผลย่อย 9 | SURE |
| DESC_SUB10 | DescSub10 | ชื่อเหตุผลย่อย 10 | SURE |
| DESC_SUB11 | DescSub11 | ชื่อเหตุผลย่อย 11 | SURE |
| DESC_SUB12 | DescSub12 | ชื่อเหตุผลย่อย 12 | SURE |
| DESC_SUB13 | DescSub13 | ชื่อเหตุผลย่อย 13 | SURE |
| DESC_SUB14 | DescSub14 | ชื่อเหตุผลย่อย 14 | SURE |
| DESC_SUB15 | DescSub15 | ชื่อเหตุผลย่อย 15 | SURE |
| DESC_SUB16 | DescSub16 | ชื่อเหตุผลย่อย 16 | SURE |
| DESC_SUB17 | DescSub17 | ชื่อเหตุผลย่อย 17 | SURE |
| DESC_SUB18 | DescSub18 | ชื่อเหตุผลย่อย 18 | SURE |
| DESC_SUB19 | DescSub19 | ชื่อเหตุผลย่อย 19 | SURE |
| DESC_SUB20 | DescSub20 | ชื่อเหตุผลย่อย 20 | SURE |
| DESC_SUB21 | DescSub21 | ชื่อเหตุผลย่อย 21 | SURE |
| DESC_SUB22 | DescSub22 | ชื่อเหตุผลย่อย 22 | SURE |
| DESC_SUB23 | DescSub23 | ชื่อเหตุผลย่อย 23 | SURE |
| DESC_SUB24 | DescSub24 | ชื่อเหตุผลย่อย 24 | SURE |
| DESC_SUB25 | DescSub25 | ชื่อเหตุผลย่อย 25 | SURE |
| DESC_SUB26 | DescSub26 | ชื่อเหตุผลย่อย 26 | SURE |
| DESC_SUB27 | DescSub27 | ชื่อเหตุผลย่อย 27 | SURE |
| DESC_SUB28 | DescSub28 | ชื่อเหตุผลย่อย 28 | SURE |
| DESC_SUB29 | DescSub29 | ชื่อเหตุผลย่อย 29 | SURE |
| DESC_SUB30 | DescSub30 | ชื่อเหตุผลย่อย 30 | SURE |
| DESC_SUB31 | DescSub31 | ชื่อเหตุผลย่อย 31 | SURE |
| DESC_SUB32 | DescSub32 | ชื่อเหตุผลย่อย 32 | SURE |
| DESC_SUB33 | DescSub33 | ชื่อเหตุผลย่อย 33 | SURE |
| DESC_SUB34 | DescSub34 | ชื่อเหตุผลย่อย 34 | SURE |
| DESC_SUB35 | DescSub35 | ชื่อเหตุผลย่อย 35 | SURE |
| DESC_SUB36 | DescSub36 | ชื่อเหตุผลย่อย 36 | SURE |
| DESC_SUB37 | DescSub37 | ชื่อเหตุผลย่อย 37 | SURE |
| DESC_SUB38 | DescSub38 | ชื่อเหตุผลย่อย 38 | SURE |
| DESC_SUB39 | DescSub39 | ชื่อเหตุผลย่อย 39 | SURE |
| DESC_SUB40 | DescSub40 | ชื่อเหตุผลย่อย 40 | SURE |
| DESC_SUB41 | DescSub41 | ชื่อเหตุผลย่อย 41 | SURE |
| DESC_SUB42 | DescSub42 | ชื่อเหตุผลย่อย 42 | SURE |
| DESC_SUB43 | DescSub43 | ชื่อเหตุผลย่อย 43 | SURE |
| DESC_SUB44 | DescSub44 | ชื่อเหตุผลย่อย 44 | SURE |
| DESC_SUB45 | DescSub45 | ชื่อเหตุผลย่อย 45 | SURE |
| DESC_SUB46 | DescSub46 | ชื่อเหตุผลย่อย 46 | SURE |
| DESC_SUB47 | DescSub47 | ชื่อเหตุผลย่อย 47 | SURE |
| DESC_SUB48 | DescSub48 | ชื่อเหตุผลย่อย 48 | SURE |
| DESC_SUB49 | DescSub49 | ชื่อเหตุผลย่อย 49 | SURE |
| DESC_SUB50 | DescSub50 | ชื่อเหตุผลย่อย 50 | SURE |
| DESC_SUB51 | DescSub51 | ชื่อเหตุผลย่อย 51 | SURE |
| DESC_SUB52 | DescSub52 | ชื่อเหตุผลย่อย 52 | SURE |
| DESC_SUB53 | DescSub53 | ชื่อเหตุผลย่อย 53 | SURE |
| DESC_SUB54 | DescSub54 | ชื่อเหตุผลย่อย 54 | SURE |
| DESC_SUB55 | DescSub55 | ชื่อเหตุผลย่อย 55 | SURE |
| DESC_SUB56 | DescSub56 | ชื่อเหตุผลย่อย 56 | SURE |
| DESC_SUB57 | DescSub57 | ชื่อเหตุผลย่อย 57 | SURE |
| DESC_SUB58 | DescSub58 | ชื่อเหตุผลย่อย 58 | SURE |
| DESC_SUB59 | DescSub59 | ชื่อเหตุผลย่อย 59 | SURE |
| DESC_SUB60 | DescSub60 | ชื่อเหตุผลย่อย 60 | SURE |
| DESC_SUB61 | DescSub61 | ชื่อเหตุผลย่อย 61 | SURE |
| DESC_SUB62 | DescSub62 | ชื่อเหตุผลย่อย 62 | SURE |
| DESC_SUB63 | DescSub63 | ชื่อเหตุผลย่อย 63 | SURE |
| DESC_SUB64 | DescSub64 | ชื่อเหตุผลย่อย 64 | SURE |
| DESC_SUB65 | DescSub65 | ชื่อเหตุผลย่อย 65 | SURE |
| DESC_SUB66 | DescSub66 | ชื่อเหตุผลย่อย 66 | SURE |
| DESC_SUB67 | DescSub67 | ชื่อเหตุผลย่อย 67 | SURE |
| DESC_SUB68 | DescSub68 | ชื่อเหตุผลย่อย 68 | SURE |
| DESC_SUB69 | DescSub69 | ชื่อเหตุผลย่อย 69 | SURE |
| DESC_SUB70 | DescSub70 | ชื่อเหตุผลย่อย 70 | SURE |
| DESC_SUB71 | DescSub71 | ชื่อเหตุผลย่อย 71 | SURE |
| DESC_SUB72 | DescSub72 | ชื่อเหตุผลย่อย 72 | SURE |
| DESC_SUB73 | DescSub73 | ชื่อเหตุผลย่อย 73 | SURE |
| DESC_SUB74 | DescSub74 | ชื่อเหตุผลย่อย 74 | SURE |
| DESC_SUB75 | DescSub75 | ชื่อเหตุผลย่อย 75 | SURE |
| DESC_SUB76 | DescSub76 | ชื่อเหตุผลย่อย 76 | SURE |
| DESC_SUB77 | DescSub77 | ชื่อเหตุผลย่อย 77 | SURE |
| DESC_SUB78 | DescSub78 | ชื่อเหตุผลย่อย 78 | SURE |
| DESC_SUB79 | DescSub79 | ชื่อเหตุผลย่อย 79 | SURE |
| DESC_SUB80 | DescSub80 | ชื่อเหตุผลย่อย 80 | SURE |
| DESC_SUB81 | DescSub81 | ชื่อเหตุผลย่อย 81 | SURE |
| DESC_SUB82 | DescSub82 | ชื่อเหตุผลย่อย 82 | SURE |
| DESC_SUB83 | DescSub83 | ชื่อเหตุผลย่อย 83 | SURE |
| DESC_SUB84 | DescSub84 | ชื่อเหตุผลย่อย 84 | SURE |
| DESC_SUB85 | DescSub85 | ชื่อเหตุผลย่อย 85 | SURE |
| DESC_SUB86 | DescSub86 | ชื่อเหตุผลย่อย 86 | SURE |
| DESC_SUB87 | DescSub87 | ชื่อเหตุผลย่อย 87 | SURE |
| DESC_SUB88 | DescSub88 | ชื่อเหตุผลย่อย 88 | SURE |
| DESC_SUB89 | DescSub89 | ชื่อเหตุผลย่อย 89 | SURE |
| DESC_SUB90 | DescSub90 | ชื่อเหตุผลย่อย 90 | SURE |
| DESC_SUB91 | DescSub91 | ชื่อเหตุผลย่อย 91 | SURE |
| DESC_SUB92 | DescSub92 | ชื่อเหตุผลย่อย 92 | SURE |
| DESC_SUB93 | DescSub93 | ชื่อเหตุผลย่อย 93 | SURE |
| DESC_SUB94 | DescSub94 | ชื่อเหตุผลย่อย 94 | SURE |
| DESC_SUB95 | DescSub95 | ชื่อเหตุผลย่อย 95 | SURE |
| DESC_SUB96 | DescSub96 | ชื่อเหตุผลย่อย 96 | SURE |
| DESC_SUB97 | DescSub97 | ชื่อเหตุผลย่อย 97 | SURE |
| DESC_SUB98 | DescSub98 | ชื่อเหตุผลย่อย 98 | SURE |
| DESC_SUB99 | DescSub99 | ชื่อเหตุผลย่อย 99 | SURE |
| DESC_SUB100 | DescSub100 | ชื่อเหตุผลย่อย 100 | SURE |
| DT_IMAGE | ImageNo | เลขรูป ? (ไม่ยืนยัน) | UNSURE |
| DT_IMAGE2 | ImageNo2 | เลขรูป 2 ? (ไม่ยืนยัน) | UNSURE |

## OEE.SysClient  (dbo.sys_client) - เครื่อง client ของ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| CLIENT_NO | ClientNo | เลข client | UNSURE |

## OEE.SysSci  (dbo.sys_sci) - รายชื่อเครื่องจักร + ตัวนับ live ของ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| Index | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| SCI_NO | SciNo | เลข SCI ของเครื่อง (ไม่รู้ความหมาย SCI) | UNSURE |
| Enable | IsEnabled | 1 = ใช้งาน | SURE |
| Enable2 | IsEnabled2 | ใช้งาน 2 (ไม่รู้ความต่าง) | UNSURE |
| ACT_1 | Act1 | ยอด live ช่อง 1 ? (ไม่ยืนยัน) | UNSURE |
| ACT_2 | Act2 | ยอด live ช่อง 2 ? (ไม่ยืนยัน) | UNSURE |
| ACT_3 | Act3 | ยอด live ช่อง 3 ? (ไม่ยืนยัน) | UNSURE |
| ACT_4 | Act4 | ยอด live ช่อง 4 ? (ไม่ยืนยัน) | UNSURE |
| ACT_5 | Act5 | ยอด live ช่อง 5 ? (ไม่ยืนยัน) | UNSURE |
| ACT_6 | Act6 | ยอด live ช่อง 6 ? (ไม่ยืนยัน) | UNSURE |
| ACT_7 | Act7 | ยอด live ช่อง 7 ? (ไม่ยืนยัน) | UNSURE |
| ACT_8 | Act8 | ยอด live ช่อง 8 ? (ไม่ยืนยัน) | UNSURE |
| ACT_9 | Act9 | ยอด live ช่อง 9 ? (ไม่ยืนยัน) | UNSURE |
| ACT_10 | Act10 | ยอด live ช่อง 10 ? (ไม่ยืนยัน) | UNSURE |
| ACT_11 | Act11 | ยอด live ช่อง 11 ? (ไม่ยืนยัน) | UNSURE |
| ACT_12 | Act12 | ยอด live ช่อง 12 ? (ไม่ยืนยัน) | UNSURE |
| ACT_13 | Act13 | ยอด live ช่อง 13 ? (ไม่ยืนยัน) | UNSURE |
| ACT_14 | Act14 | ยอด live ช่อง 14 ? (ไม่ยืนยัน) | UNSURE |
| ACT_15 | Act15 | ยอด live ช่อง 15 ? (ไม่ยืนยัน) | UNSURE |
| ACT_16 | Act16 | ยอด live ช่อง 16 ? (ไม่ยืนยัน) | UNSURE |
| ACT_17 | Act17 | ยอด live ช่อง 17 ? (ไม่ยืนยัน) | UNSURE |
| ACT_18 | Act18 | ยอด live ช่อง 18 ? (ไม่ยืนยัน) | UNSURE |
| ACT_19 | Act19 | ยอด live ช่อง 19 ? (ไม่ยืนยัน) | UNSURE |
| ACT_20 | Act20 | ยอด live ช่อง 20 ? (ไม่ยืนยัน) | UNSURE |
| ACT_21 | Act21 | ยอด live ช่อง 21 ? (ไม่ยืนยัน) | UNSURE |
| ACT_22 | Act22 | ยอด live ช่อง 22 ? (ไม่ยืนยัน) | UNSURE |
| ACT_23 | Act23 | ยอด live ช่อง 23 ? (ไม่ยืนยัน) | UNSURE |
| ACT_24 | Act24 | ยอด live ช่อง 24 ? (ไม่ยืนยัน) | UNSURE |
| ACTT_1 | ActTime1 | เวลาของยอด live ช่อง 1 ? | UNSURE |
| ACTT_2 | ActTime2 | เวลาของยอด live ช่อง 2 ? | UNSURE |
| ACTT_3 | ActTime3 | เวลาของยอด live ช่อง 3 ? | UNSURE |
| ACTT_4 | ActTime4 | เวลาของยอด live ช่อง 4 ? | UNSURE |
| ACTT_5 | ActTime5 | เวลาของยอด live ช่อง 5 ? | UNSURE |
| ACTT_6 | ActTime6 | เวลาของยอด live ช่อง 6 ? | UNSURE |
| ACTT_7 | ActTime7 | เวลาของยอด live ช่อง 7 ? | UNSURE |
| ACTT_8 | ActTime8 | เวลาของยอด live ช่อง 8 ? | UNSURE |
| ACTT_9 | ActTime9 | เวลาของยอด live ช่อง 9 ? | UNSURE |
| ACTT_10 | ActTime10 | เวลาของยอด live ช่อง 10 ? | UNSURE |
| ACTT_11 | ActTime11 | เวลาของยอด live ช่อง 11 ? | UNSURE |
| ACTT_12 | ActTime12 | เวลาของยอด live ช่อง 12 ? | UNSURE |
| ACTT_13 | ActTime13 | เวลาของยอด live ช่อง 13 ? | UNSURE |
| ACTT_14 | ActTime14 | เวลาของยอด live ช่อง 14 ? | UNSURE |
| ACTT_15 | ActTime15 | เวลาของยอด live ช่อง 15 ? | UNSURE |
| ACTT_16 | ActTime16 | เวลาของยอด live ช่อง 16 ? | UNSURE |
| ACTT_17 | ActTime17 | เวลาของยอด live ช่อง 17 ? | UNSURE |
| ACTT_18 | ActTime18 | เวลาของยอด live ช่อง 18 ? | UNSURE |
| ACTT_19 | ActTime19 | เวลาของยอด live ช่อง 19 ? | UNSURE |
| ACTT_20 | ActTime20 | เวลาของยอด live ช่อง 20 ? | UNSURE |
| ACTT_21 | ActTime21 | เวลาของยอด live ช่อง 21 ? | UNSURE |
| ACTT_22 | ActTime22 | เวลาของยอด live ช่อง 22 ? | UNSURE |
| ACTT_23 | ActTime23 | เวลาของยอด live ช่อง 23 ? | UNSURE |
| ACTT_24 | ActTime24 | เวลาของยอด live ช่อง 24 ? | UNSURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| PLAN_1 | Plan1 | แผน live ช่อง 1 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_2 | Plan2 | แผน live ช่อง 2 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_3 | Plan3 | แผน live ช่อง 3 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_4 | Plan4 | แผน live ช่อง 4 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_5 | Plan5 | แผน live ช่อง 5 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_6 | Plan6 | แผน live ช่อง 6 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_7 | Plan7 | แผน live ช่อง 7 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_8 | Plan8 | แผน live ช่อง 8 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_9 | Plan9 | แผน live ช่อง 9 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_10 | Plan10 | แผน live ช่อง 10 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_11 | Plan11 | แผน live ช่อง 11 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_12 | Plan12 | แผน live ช่อง 12 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_13 | Plan13 | แผน live ช่อง 13 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_14 | Plan14 | แผน live ช่อง 14 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_15 | Plan15 | แผน live ช่อง 15 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_16 | Plan16 | แผน live ช่อง 16 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_17 | Plan17 | แผน live ช่อง 17 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_18 | Plan18 | แผน live ช่อง 18 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_19 | Plan19 | แผน live ช่อง 19 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_20 | Plan20 | แผน live ช่อง 20 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_21 | Plan21 | แผน live ช่อง 21 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_22 | Plan22 | แผน live ช่อง 22 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_23 | Plan23 | แผน live ช่อง 23 ? (ไม่ยืนยัน) | UNSURE |
| PLAN_24 | Plan24 | แผน live ช่อง 24 ? (ไม่ยืนยัน) | UNSURE |
| X | X | ตำแหน่ง X บนแผนผัง FiSMaC | UNSURE |
| Y | Y | ตำแหน่ง Y บนแผนผัง FiSMaC | UNSURE |
| MAP_STATUS | MapStatus | สถานะบนแผนผัง ? | UNSURE |
| LINE_CODE | LineCode | รหัสไลน์ | SURE |
| LINE_NAME | LineName | ชื่อไลน์ | SURE |
| M_OPERATER_IN | OperatorIn | พนักงานเข้า ? (ไม่ยืนยัน) | UNSURE |
| M_OPERATER_OUT | OperatorOut | พนักงานออก ? (ไม่ยืนยัน) | UNSURE |
| LINE_INDEX | LineIndex | ลำดับไลน์ | UNSURE |
| LB_DATA | LbData | ไม่รู้ความหมาย | UNSURE |

## OEE.SysStatus  (dbo.sys_status) - สถานะระบบ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| G_TIME_LINE | TimeLine | ข้อมูล timeline ของ FiSMaC ? (ไม่ยืนยัน) | UNSURE |

## OEE.SysTcp  (dbo.sys_tcp) - อุปกรณ์ TCP ของ FiSMaC

| source | new | ความหมาย | |
|---|---|---|---|
| Index | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| Enable | IsEnabled | 1 = ใช้งาน | SURE |
| TCP_NAME | TcpName | ชื่ออุปกรณ์ TCP | UNSURE |

## OEE.UncData  (dbo.unc_data) - บันทึก UNC

| source | new | ความหมาย | |
|---|---|---|---|
| INDEX_NO | IndexNo | เลขแถวจาก FiSMaC (key) | SURE |
| PDT_IP | ProductionIP | กลุ่ม IP ของเครื่อง (คู่กับ ProductionID = รหัสเครื่อง) | SURE |
| PDT_ID | ProductionID | เลขเครื่องใน IP (คู่กับ ProductionIP) | SURE |
| PDT_NAME | ProductionName | ชื่อเครื่อง / ไลน์ที่แสดง | SURE |
| TIME_START | StartTime | เวลาเริ่ม | SURE |
| PART_NO | PartNo | รหัสชิ้นงาน | SURE |
| PART_NAME | PartName | ชื่อชิ้นงาน | SURE |
| JOB_ORDER | JobOrder | เลข W/O | SURE |
| LOT_ORDER | LotOrder | เลข LOT | SURE |
| NC_CODE | NcCode | รหัส NC | SURE |
| NC_DETAIL | NcDetail | รายละเอียด NC | SURE |
| NC_QTY | NcQty | จำนวน NC | SURE |
| UNC_CODE | UncCode | รหัส UNC (ไม่รู้ความหมาย UNC) | UNSURE |
| UNC_DETAIL | UncDetail | รายละเอียด UNC | UNSURE |
