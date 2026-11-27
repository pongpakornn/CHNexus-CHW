-- ============================================================================
-- 78_Customers_Thai_From_ERP.sql : Customer NAME (THAI) + names from ERP  (writes CHR-Nexus only)
--   Source: ERP RD01CUST, copied with SELECT only (ERP .10 is never written):
--     FCUSHORTNM = CustomerCode · FCUNAME = CustomerName (UPPERCASE) · FCUNAMET = CustomerNameThai
--   1) adds Master.Customers.CustomerNameThai NVARCHAR(200) NULL
--   2) existing customer (same code): ONLY when @fillExisting = 1 (default 0 = existing rows untouched)
--      fills CustomerName only when empty, CustomerNameThai only when empty
--      (names already typed in CHR-Nexus are kept) · old values saved in Master.Customers_Bak78
--   3) code not in CHR-Nexus yet: added as ACTIVE (CreatedBy SCRIPT78)
--   nothing is deleted · customers not in ERP are not touched · safe to re-run
--   rollback: 78_Customers_Thai_From_ERP_rollback.sql
-- ============================================================================
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO
IF DB_NAME() <> N'CHR-Nexus' OR OBJECT_ID(N'Master.Customers', N'U') IS NULL
BEGIN RAISERROR(N'Run on CHR-Nexus only (Master.Customers) - nothing was changed', 16, 1); SET NOEXEC ON; END
GO
IF COL_LENGTH(N'Master.Customers', N'CustomerNameThai') IS NULL
    ALTER TABLE Master.Customers ADD CustomerNameThai NVARCHAR(200) NULL;
IF OBJECT_ID(N'Master.Customers_Bak78', N'U') IS NULL
    CREATE TABLE Master.Customers_Bak78 (CustomerID INT NOT NULL PRIMARY KEY, CustomerName NVARCHAR(200) NULL, CustomerNameThai NVARCHAR(200) NULL, SavedDate DATETIME NOT NULL DEFAULT (GETDATE()));
GO
DECLARE @erp TABLE (Code NVARCHAR(50) NOT NULL PRIMARY KEY, NameEng NVARCHAR(200) NULL, NameThai NVARCHAR(200) NULL);
INSERT INTO @erp (Code, NameEng, NameThai) VALUES
(N'3P', N'3P GTT WORKSHOP,', N'3P GTT Workshop,'),
(N'AH', N'AAPICO HITECH PUBLIC COMPANY LIMITED', N'บริษัท อาปิโก ไฮเทค จำกัด (มหาชน)'),
(N'AHMC', N'บริษัท เอเชี่ยนฮอนด้ามอเตอร์ จำกัด', N'บริษัท เอเชี่ยนฮอนด้ามอเตอร์ จำกัด'),
(N'AHT', N'AAPICO HITECH TOOLING COMPANY LIMITED', N'บริษัท อาปิโก ไฮเทค ทูลลิ่ง จำกัด'),
(N'ANC', N'ห้างหุ้นส่วนจำกัด เอ เอ็น ซี เซอร์วิส แอนด์ รีไซคลิง', N'ห้างหุ้นส่วนจำกัด เอ เอ็น ซี เซอร์วิส แอนด์ รีไซคลิง'),
(N'ANON', N'บริษัท อานนท์ สตีล จำกัด', N'บริษัท อานนท์ สตีล จำกัด'),
(N'ASICO (1)', N'ABLE SANOH INDUSTRIES (1996) CO.,LTD.', N'บริษัท เอเบิล ซาโน่ อินดัสตรีส์ (1996) จำกัด'),
(N'ASICO (2)', N'ABLE SANOH INDUSTRIES (1996) CO.,LTD.', N'บริษัท เอเบิล ซาโน่ อินดัสตรีส์ (1996) จำกัด'),
(N'BECC', N'BANGKOK EASTERN COIL CENTER CO.,LTD.', N'บริษัท บางกอกอิสเทิร์นคอยล์เซ็นเตอร์ จำกัด'),
(N'BKK', N'BANGKOK BANK - KINGKAEW', N'ธนาคารกรุงเทพ จำกัด (มหาชน) สาขาย่อยกิ่งแก้ว'),
(N'CH&L', N'บริษัท ชลิต แอนด์ ล้วน จำกัด', N'บริษัท ชลิต แอนด์ ล้วน จำกัด'),
(N'CHA', N'CH.AUTO PARTS CO.,LTD.', N'บริษัท ซีเอชโอโตพาร์ต จำกัด'),
(N'CHAI', N'CH.AUTOINDUSTRY CO.,LTD.', N'บริษัท ซีเอชโอโตอินดัสตรี่ จำกัด'),
(N'CHAI (2)', N'CH.AUTOINDUSTRY CO.,LTD.', N'บริษัท ซีเอชโอโตอินดัสตรี่ จำกัด'),
(N'CHEV', N'CHEVROLET SALES (THAILAND) LIMITED', N'Chevrolet Sales (Thailand) Limited'),
(N'CHI', N'CH.INDUSTRY CO.,LTD.', N'บริษัท ซีเอช อินดัสตรี่ จำกัด'),
(N'CHL', N'CH.LOHAKIT CO.,LTD.', N'บริษัท ซีเอชโลหะกิจ จำกัด'),
(N'CHM', N'CH. MANUFACTURING CO., LTD.', N'บริษัท ซีเอชแมนูแฟคเจอริ่ง จำกัด (สำนักงานใหญ่)'),
(N'CHR', N'CH.RADIATORS CO.,LTD.', N'Ch.Radiators Co.,Ltd.'),
(N'CHS', N'CH.STEEL WORKS CO.,LTD', N'บริษัท ซีเอชสตีลเวอคส์ จำกัด'),
(N'CHT', N'CH.THERMO CO.,LTD.', N'บริษัท ซีเอช.เทอร์โม จำกัด'),
(N'CHV', N'CH.VATANAYONT (1966) CO.,LTD.', N'บริษัท ช.วัฒนายนต์ (1966) จำกัด'),
(N'CHV (2)', N'CH.VATANAYONT (1966) CO.,LTD.', N'บริษัท ช.วัฒนายนต์ (1966) จำกัด'),
(N'CHW', N'CH.WATANAYONT CO.,LTD.', N'บริษัท ซีเอชวัฒนายนต์ จำกัด'),
(N'CJT', N'CJT INDUSTRY CO., LTD.', N'บริษัท ซี เจ ที อินดัสทรี จำกัด'),
(N'CNR', N'ร้านชาญณรงค์ วิศวกิจ', N'ร้านชาญณรงค์ วิศวกิจ'),
(N'CNS', N'บริษัท ซินนิสกาย จำกัด', N'บริษัท ซินนิสกาย จำกัด'),
(N'CRM', N'บริษัท ซี อาร์ เอ็ม ซัพพลาย จำกัด', N'บริษัท ซี อาร์ เอ็ม ซัพพลาย จำกัด'),
(N'CSM', N'CS.METAL CO.,LTD', N'บจก.ซี เอส เมทอล'),
(N'CSN', N'บริษัท ซีเอสนันเฟอร์รัส เซ็นเตอร์ จำกัด', N'บริษัท ซีเอสนันเฟอร์รัส เซ็นเตอร์ จำกัด'),
(N'CST', N'CST STEEL CENTER CO., LTD.', N'บจก.ซีเอสที สตีลเซนเตอร์'),
(N'DAI(2)', N'DAIWA KASEI (THAILAND) CO.,LTD.', N'บริษัท ไดวา คาเซอิ (ไทยแลนด์) จำกัด'),
(N'DAL', N'DAISIN ART LOGISTICS CO.,LTD', N'DAISIN ART LOGISTICS CO.,LTD'),
(N'DAT', N'DAIWA KASEI (THAILAND) CO.,LTD.', N'บริษัท ไดวา คาเซอิ (ไทยแลนด์) จำกัด'),
(N'DHT', N'DONGVO (HANGZHOU) TRUCK CO.,LTD.', N'Dongvo (Hangzhou) Truck Co.,Ltd.'),
(N'DIL', N'บจก.ดี อาร์ อินดัสเตรียล', N'บจก.ดี อาร์ อินดัสเตรียล'),
(N'DIN', N'นายดำเนิน อินสอน', N'นายดำเนิน อินสอน'),
(N'DNM', N'DONGFENG NISSAN DIESEL MOTOR CO.,LTD.', N'Dongfeng Nissan Diesel Motor Co.,Ltd.'),
(N'DNTH', N'DENSO (THAILAND) CO.,LTD.', N'บริษัท เด็นโซ่ (ประเทศไทย) จำกัด'),
(N'DNTH1', N'DENSO (THAILAND) CO.,LTD.', N'บริษัท เด็นโซ่ (ประเทศไทย) จำกัด'),
(N'DPEM', N'DAIHATSU PERODUA ENGINE MANUFACTURING SDN BHD', N'Daihatsu Perodua Engine Manufacturing SDN BHD'),
(N'FBM', N'4B METAL (THAILAND) COMPANY LIMITED', N'บริษัท โฟร์ บี เมททอล (ประเทศไทย) จำกัด'),
(N'FIS', N'FAURECIA INTERIOR SYSTEMS (THAILAND) CO.,LTD.', N'Faurecia Interior Systems (Thailand) Co.,Ltd.'),
(N'FISAF', N'FAURECIA INTERIOR SYSTEMS PTA (PTY) LTD.', N'Faurecia Interior Systems PTA (Pty) Ltd.'),
(N'FISV', N'FAURECIA INTERIOR SYSTEMS (VIETNAM) CO.,LTD.', N'Faurecia Interior Systems (Vietnam) Co.,Ltd.'),
(N'FSIS', N'FAURECIA & SUMMIT INTERIOR SYSTEMS (THAILAND) CO.,LTD.', N'Faurecia & Summit Interior Systems (Thailand) Co.,Ltd.'),
(N'GIR', N'GIRLOCK BRAKES S.A', N'GIRLOCK BRAKES S.A'),
(N'GMB', N'GENERAL MOTORS DO BRASIL LTDA.', N'General Motors do Brasil Ltda.'),
(N'GMCC', N'GMCC AND WELLING APPLIANCE COMPONENT (THAILAND) CO., LTD.', N'บริษัท จีเอ็มซีซี แอนด์ เวลลิ่ง แอพพลายแอนซ์ คอมโพเนนท์ (ประเทศไทย) จำกัด'),
(N'GML', N'GENERAL MOTORS LLC', N'General Motors LLC'),
(N'GMM', N'GENERAL MOTORS DE MEXICO S.DE R.L.DE C.V.', N'General Motors de Mexico S.de R.L.de C.V.'),
(N'GMTH', N'GENERAL MOTORS (THAILAND) LIMITED', N'General Motors (Thailand) Limited'),
(N'GPW', N'GREEN POWER WORK CO.,LTD', N'บริษัท กรีน เพาเวอร์ เวิร์ค จำกัด'),
(N'GQF', N'บริษัท กรีน ควอลิตี้ ฟินนิชชิ่ง จำกัด', N'บริษัท กรีน ควอลิตี้ ฟินนิชชิ่ง จำกัด'),
(N'H-ONE', N'H-ONE PARTS (THAILAND) CO.,LTD.', N'บริษัท เอช-วัน พาร์ทส์ (ประเทศไทย) จำกัด'),
(N'HATC', N'HONDA AUTOMOBILE (THAILAND) CO.,LTD.', N'บริษัท ฮอนด้า ออโตโมบิล (ประเทศไทย) จำกัด'),
(N'HATC2', N'HONDA AUTOMOBILE (THAILAND) CO.,LTD.', N'บริษัท ฮอนด้า ออโตโมบิล (ประเทศไทย) จำกัด'),
(N'HBT', N'HOSEI BRAKE (THAILAND) CO.,LTD.', N'บริษัท โฮเซอิ เบรค (ไทยแลนด์) จำกัด'),
(N'HDK', N'HIDAKA YOOKOO ENTERPRISES CO.,LTD.', N'บริษัท ฮีดากาโยโก เอ็นเตอร์ไพรส์ จำกัด'),
(N'HMMT1', N'HINO MOTORS MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่มอเตอร์ส แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HMMT2', N'HINO MOTORS MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่มอเตอร์ส แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HMMT3', N'HINO MOTORS MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่มอเตอร์ส แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HMMT4', N'HINO MOTORS MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่มอเตอร์ส แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HMST', N'HINO MOTORS SALES (THAILAND) LTD.', N'บริษัท ฮีโน่มอเตอร์สเซลส์ (ประเทศไทย) จำกัด'),
(N'HPMT', N'HINO POWERTRAIN MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่เพาเวอร์เทรน แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HPMT4', N'HINO POWERTRAIN MANUFACTURING (THAILAND) LTD.', N'บริษัท ฮีโน่เพาเวอร์เทรน แมนูแฟคเจอริ่ง (ประเทศไทย) จำกัด'),
(N'HRAP', N'HONDA R&D ASIA PACIFIC CO.,LTD.', N'Honda R&D Asia Pacific Co.,Ltd.'),
(N'HRAP1', N'HONDA R&D ASIA PACIFIC CO., LTD.', N'บริษัท ฮอนด้า อาร์แอนด์ดี เอเชีย แปซิฟิค จำกัด'),
(N'IMM', N'IMM MACHINERY CO.,LTD.', N'บจก.ไอ เอ็ม เอ็ม แมชชีนเนอรี่'),
(N'IMP', N'ห้างหุ้นส่วนจำกัด อิมมานูเอล พาร์ท แอนด์ เซอร์วิส', N'ห้างหุ้นส่วนจำกัด อิมมานูเอล พาร์ท แอนด์ เซอร์วิส'),
(N'JATH', N'JTEKT AUTOMOTIVE (THAILAND) CO.,LTD.', N'บริษัท เจเทคโตะ ออโตโมทีฟ (ไทยแลนด์) จำกัด'),
(N'JB', N'J BUILT ENGINEERING CO., LTD.', N'บริษัท เจบิวท์ เอ็นจิเนียริ่ง จำกัด'),
(N'JCSTH', N'JTEKT COLUMN SYSTEMS (THAILAND) CO.,LTD', N'บริษัท เจเทคโตะ คอลัมน์ ซิสเต็มส์ (ไทยแลนด์) จำกัด'),
(N'JMI', N'JING MEI INDUSTRIAL LIMITED.', N'JING MEI INDUSTRIAL LIMITED.'),
(N'JNT', N'ห้างหุ้นส่วนจำกัด เจ เอ็น ที แมนูแฟคเจอริ่ง', N'ห้างหุ้นส่วนจำกัด เจ เอ็น ที แมนูแฟคเจอริ่ง'),
(N'JS', N'ห้างหุ้นส่วนจำกัด เจ เอส ก๊อปปี้ เซอร์วิส', N'ห้างหุ้นส่วนจำกัด เจ เอส ก๊อปปี้ เซอร์วิส'),
(N'KATT', N'KOJIMA AUTO TECHNOLOGY (THAILAND) CO.,LTD. HEAD OFFICE', N'บริษัท โคจิมะ ออโต้ เทคโนโลยี (ไทยแลนด์) จำกัด'),
(N'KBANK', N'KASIKORN BANK -PU CHAO', N'ธนาคารกสิกรไทย- ออมทรัพย์ สาขาปู่เจ้าสมิงพราย'),
(N'KET', N'KUBOTA ENGINE (THAILAND) CO.,LTD.', N'Kubota Engine (Thailand) Co.,Ltd.'),
(N'KFTC', N'KOSEN FIBERTEC (THAILAND) CO.,LTD.', N'บริษัท โคเซ็น ไฟเบอร์เทค (ประเทศไทย) จำกัด'),
(N'KMT', N'KUBOTA MACHINERY TRADING CO.,LTD.', N'Kubota Machinery Trading Co.,Ltd.'),
(N'KPS', N'บริษัท โกโจพาร์ทส สแตนดาร์ด จำกัด', N'บริษัท โกโจพาร์ทส สแตนดาร์ด จำกัด'),
(N'KPTT', N'บริษัท คูโบต้า โพรเคียวเมนต์ แอนด์ เทรดดิ้ง (ประเทศไทย) จำกัด', N'บริษัท คูโบต้า โพรเคียวเมนต์ แอนด์ เทรดดิ้ง (ประเทศไทย) จำกัด'),
(N'KTP', N'ห้างหุ้นส่วนจำกัด เค.ที.พี. อินดัสตรีส์', N'ห้างหุ้นส่วนจำกัด เค.ที.พี. อินดัสตรีส์'),
(N'KYE', N'KANG YONG ELECTRIC PUBLIC COMPANY LIMITED', N'บริษัท กันยงอีเลคทริก จำกัด (มหาชน)'),
(N'MBG', N'คณะบุคคล เอ็ม.บี.จี.ฟอร์คลิฟท์', N'คณะบุคคล เอ็ม.บี.จี.ฟอร์คลิฟท์'),
(N'MDP', N'บริษัท โมลด์ ได แอน พาร์ท เอ็นจิเนียริ่ง จำกัด', N'บริษัท โมลด์ ได แอน พาร์ท เอ็นจิเนียริ่ง จำกัด'),
(N'MERZ', N'MERZ INNOVATION CO.,LTD.', N'บริษัท เมิร์ซ อินโนเวชั่น จำกัด'),
(N'MNT', N'นายมนูญ เตียวิวัฒน์', N'นายมนูญ เตียวิวัฒน์'),
(N'MSFT', N'MAHLE SIAM THERMAL AND FLUID SYSTEMS (THAILAND) CO.,LTD.', N'บริษัท มาห์เล สยาม เทอร์มอล แอนด์ ฟลูอิด ซิสเต็มส์ (ประเทศไทย) จำกัด'),
(N'MTH', N'MARELLI (THAILAND) CO.,LTD.', N'บริษัท มาเรลลี (ประเทศไทย) จำกัด'),
(N'NMT', N'NISSAN MOTOR (THAILAND) CO.,LTD.', N'บริษัท นิสสัน มอเตอร์ (ประเทศไทย) จำกัด'),
(N'NMT1', N'NISSAN MOTOR (THAILAND) CO.,LTD.', N'NISSAN MOTOR (THAILAND) CO.,LTD.'),
(N'NMTH', N'NISSAN MOTOR (THAILAND) CO.,LTD.', N'บริษัท นิสสัน มอเตอร์ (ประเทศไทย) จำกัด'),
(N'NPT', N'บริษัท นิสสัน พาวเวอร์เทรน (ประเทศไทย) จำกัด', N'บริษัท นิสสัน พาวเวอร์เทรน (ประเทศไทย) จำกัด'),
(N'NTN', N'บริษัท เอ็น.ที.เอ็น. จำกัด', N'บริษัท เอ็น.ที.เอ็น. จำกัด'),
(N'NTS', N'บริษัท นิสสัน เทรดดิ้ง (ไทยแลนด์) จำกัด', N'บริษัท นิสสัน เทรดดิ้ง (ไทยแลนด์) จำกัด'),
(N'OGAWA', N'OGAWA ASIA CO., LTD.', N'บริษัท โอกาวา เอเซีย จำกัด'),
(N'OWN', N'OWENS INDUSTRIAL CO.,LTD.', N'OWENS INDUSTRIAL CO.,LTD.'),
(N'PAK', N'บริษัท พี.เอ.เค. เมทัล กรุ๊ป จำกัด', N'บริษัท พี.เอ.เค. เมทัล กรุ๊ป จำกัด'),
(N'PAS', N'P.A. AUTO SUPPLY CO.,LTD.', N'บริษัท พี.เอ.ออโต้ ซัพพลาย จำกัด'),
(N'PAT', N'นางสาวภัทรา พงษ์วัฒนานุสรณ์', N'นางสาวภัทรา พงษ์วัฒนานุสรณ์'),
(N'PFT', N'PERFECT TOOLING CC', N'PERFECT TOOLING cc'),
(N'PHAN', N'นายผัน สุตนนท์', N'นายผัน สุตนนท์'),
(N'PHP', N'บริษัท ประดิษฐ์ ไฮดรอลิก พาร์ท จำกัด', N'บริษัท ประดิษฐ์ ไฮดรอลิก พาร์ท จำกัด'),
(N'PL', N'PATARAPONG LOGISTIC CO.,LTD.', N'บริษัท ภัทรพงษ์ โลจิสติคส์ จำกัด'),
(N'PMC', N'บริษัท พรีซิชั่น แมนูแฟคเจอริ่ง จำกัด', N'บริษัท พรีซิชั่น แมนูแฟคเจอริ่ง จำกัด'),
(N'PONPUN', N'นางสาวพรพรรณ ทามณี', N'นางสาวพรพรรณ ทามณี'),
(N'POSCO', N'POSCO (THAILAND) CO.,LTD', N'บริษัท โพสโค (ไทยแลนด์) จำกัด'),
(N'PPA', N'พี.พี.แอร์', N'บริษัท พี.พี.แอร์ จำกัด'),
(N'PRA', N'นายประพล เสถียรภาพงษ์', N'นายประพล เสถียรภาพงษ์'),
(N'PSSL', N'บริษัท เรืองโรจน์ พี.สตีล จำกัด', N'บริษัท เรืองโรจน์ พี.สตีล จำกัด'),
(N'PSV', N'บริษัท พงษ์สุวิไล จำกัด', N'บริษัท พงษ์สุวิไล จำกัด'),
(N'PTT', N'PENTA THICK INDUSTRIES (THAILAND) CO.,LTD', N'บริษัท เพนต้า ทิก อินดัสทรีส์ (ไทยแลนด์) จำกัด'),
(N'RAK', N'นายรักษ์สกุล กว้างเงิน', N'นายรักษ์สกุล กว้างเงิน'),
(N'RC', N'บริษัท อาร์.ซี.โปรเกรส เทรด จำกัด', N'บริษัท อาร์.ซี. โปรเกรส เทรด จำกัด'),
(N'SA', N'SIAM AISIN CO.,LTD.', N'บริษัท สยามไอซิน จำกัด'),
(N'SB', N'บริษัท ศรีบล จำกัด', N'บริษัท ศรีบล จำกัด'),
(N'SBC', N'บริษัท ศรีบล จำกัด', N'บริษัท ศรีบล จำกัด'),
(N'SCB', N'ธนาคารไทยพาณิชย์ จำกัด (มหาชน)', N'ธนาคารไทยพาณิชย์ จำกัด (มหาชน)'),
(N'SCD', N'นางสาวสุชาดา พรมคำอินทร์', N'นางสาวสุชาดา พรมคำอินทร์'),
(N'SCK', N'บริษัท สหเซเรน จำกัด', N'บริษัท สหเซเรน จำกัด'),
(N'SCPL', N'ห้างหุ้นส่วนจำกัด ส.เจริญ เพลทติ้ง', N'ห้างหุ้นส่วนจำกัด ส.เจริญ เพลทติ้ง'),
(N'SGP', N'SAMMITR GREEN POWER COMPANY LIMITED', N'Sammitr Green Power Company Limited'),
(N'SIM', N'SCORPIOS INDUSTRIA METALURGICA LTDA.', N'Scorpios Industria Metalurgica Ltda.'),
(N'SJK', N'บริษัท สยามจักรกล ดีเวลลอปเม้นท์ จำกัด', N'บริษัท สยามจักรกล ดีเวลลอปเม้นท์ จำกัด'),
(N'SLAB', N'SUMMIT LAEMCHABANG AUTO BODY WORK CO.,LTD. (RAYONG BRANCH)', N'บริษัท ซัมมิท แหลมฉบัง โอโต บอดี้ เวิร์ค จำกัด'),
(N'SLT', N'บริษัท ศรีวิชัยลำพรรณ ทรานสปอร์ต จำกัด', N'บริษัท ศรีวิชัยลำพรรณ ทรานสปอร์ต จำกัด'),
(N'SPI', N'SPECTRA PREMIUM INDUSTRIES INC.', N'SPECTRA PREMIUM INDUSTRIES INC.'),
(N'SPP', N'คุณสุภาพร อึ้งรัตนชัย', N'คุณสุภาพร อึ้งรัตนชัย'),
(N'SPR', N'หจก.เอส พี อาร์ อินดัสทรี่', N'หจก.เอส พี อาร์ อินดัสทรี่'),
(N'SPU', N'SPECTRA PREMIUM (USA) CORP.', N'SPECTRA PREMIUM (USA) CORP.'),
(N'SRC', N'นายสุระชัย สุขกระโทก', N'นายสุระชัย สุขกระโทก'),
(N'SRW', N'นายสราวุธ หลิวชาญพิมพ์', N'นายสราวุธ หลิวชาญพิมพ์'),
(N'SSR', N'บริษัท ส.สิริขนส่ง จำกัด', N'บริษัท ส.สิริขนส่ง จำกัด'),
(N'SSTL', N'SIAM SCRAP TRADER CO.,LTD.', N'บริษัท สยามสแคร็ปเทรดเดอร์ จำกัด'),
(N'STM', N'SIAM TOYOTA MANUFACTURING CO.,LTD.', N'บริษัท สยามโตโยต้า อุตสาหกรรม จำกัด'),
(N'STM1', N'SIAM TOYOTA MANUFACTURING CO.,LTD.', N'Siam Toyota Manufacturing Co.,Ltd.'),
(N'SUC', N'สุชาติ พงษ์วัฒนานุสรณ์', N'สุชาติ พงษ์วัฒนานุสรณ์'),
(N'SUPIN', N'นางสุพิน อึ้งรัตนชัย', N'นางสุพิน อึ้งรัตนชัย'),
(N'SUR', N'นายสุริยา จำปาลา', N'นายสุริยา จำปาลา'),
(N'TBKK', N'TBKK (THAILAND) CO.,LTD.', N'บริษัท ทีบีเคเค (ประเทศไทย) จำกัด'),
(N'TGI', N'FOUNDATION FOR INDUSTRIAL DEVELOPMENT THAI-GERMAN INSTITUTE', N'อุตสาหกรรมพัฒนามูลนิธิ สถาบันไทย-เยอรมัน'),
(N'TGT', N'TOYODA GOSEI (THAILAND) CO.,LTD.', N'บริษัท โตโยด้า โกเซ (ประเทศไทย) จำกัด'),
(N'THI', N'นายทินกร มุ่งงาม', N'นายทินกร มุ่งงาม'),
(N'THKB', N'ASTEMO KORAT BRAKE SYSTEMS LIMITED', N'บริษัท แอสเตโม โคราช เบรก ซิสเตมส์ จำกัด'),
(N'TIK', N'TIK โฟรคลิฟท์', N'TIK โฟรคลิฟท์'),
(N'TIM', N'THAI IKEDA MFG.CO.,LTD.', N'บริษัท ไทย อิเคดะ เอ็มเอฟจี. จำกัด'),
(N'TIT', N'TIT CONTAINER 1976 CO.,LTD.', N'บริษัท ทีไอที คอนท์เทนเนอร์ 1976 จำกัด'),
(N'TKT', N'T.KRUNGTHAI INDUSTRIES PUBLIC CO.,LTD.', N'บริษัท ที.กรุงไทยอุตสาหกรรม จำกัด (มหาชน)'),
(N'TMA 1', N'TOYOTA MOTOR ASIA (THAILAND) CO., LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเชีย (ประเทศไทย) จํากัด'),
(N'TMA 2', N'TOYOTA MOTOR ASIA (THAILAND) CO., LTD.', N'Toyota Motor Asia (Thailand) Co., Ltd.'),
(N'TMA 3', N'TOYOTA MOTOR ASIA (THAILAND) CO., LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเชีย (ประเทศไทย) จำกัด'),
(N'TMA 4', N'TOYOTA MOTOR ASIA (THAILAND) CO., LTD.', N'Toyota Motor Asia (Thailand) Co., Ltd.'),
(N'TMAP1', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเซีย แปซิฟิค เอ็นจิเนียริ่ง แอนด์แมนูแฟคเจอริ่ง จำกัด'),
(N'TMAP2', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเซีย แปซิฟิค เอ็นจิเนียริ่ง แอนด์แมนูแฟคเจอริ่ง จำกัด'),
(N'TMAP3', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'Toyota Motor Asia Pacific Engineering & Manufacturing Co.,Ltd.'),
(N'TMAP4', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'Toyota Motor Asia Pacific Engineering & Manufacturing Co.,Ltd.'),
(N'TMAP5', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเซีย แปซิฟิค เอ็นจิเนียริ่ง แอนด์แมนูแฟคเจอริ่ง จำกัด'),
(N'TMAP6', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'Toyota Motor Asia Pacific Engineering & Manufacturing Co.,Ltd.'),
(N'TMAP7', N'TOYOTA MOTOR ASIA PACIFIC ENGINEERING & MANUFACTURING CO.,LTD.', N'บริษัท โตโยต้า มอเตอร์ เอเซีย แปซิฟิค เอ็นจิเนียริ่ง แอนด์แมนูแฟคเจอริ่ง จำกัด'),
(N'TMBP', N'TMBP LIMITED', N'TMBP Limited'),
(N'TMC', N'THAI MARUJUN CO.,LTD.', N'บริษัท ไทยมารูจูน จำกัด'),
(N'TMS', N'บริษัท ทีเอ็มเอส เซ็นเตอร์ จำกัด', N'บริษัท ทีเอ็มเอส เซ็นเตอร์ จำกัด'),
(N'TMT', N'TOYOTA MOTOR THAILAND CO.,LTD.', N'Toyota Motor Thailand Co.,Ltd.'),
(N'TNE', N'ไทยนำเอ็นจิเนียริ่ง', N'ไทยนำเอ็นจิเนียริ่ง'),
(N'TNP', N'TECHNO PLAS INDUSTRY (THAILAND) CO.,LTD.', N'บริษัท เทคโนพลาสอุตสาหกรรม (ประเทศไทย) จำกัด'),
(N'TPT', N'TAISEI PLAS (THAILAND) CO.,LTD.', N'Taisei Plas (Thailand) Co.,Ltd.'),
(N'TPU', N'บริษัท เทพาอุดมสิน 2003 จำกัด', N'บริษัท เทพาอุดมสิน 2003 จำกัด'),
(N'TRN', N'ธีรนนท์ ถนอมทรัพย์', N'ธีรนนท์ ถนอมทรัพย์'),
(N'TRW-BRAZIL', N'TRW AUTOMOTIVE - CHASSIS & OSS', N'TRW Automotive - Chassis & OSS'),
(N'TSA', N'THAI-SWEDISH ASSEMBLY CO.,LTD.', N'Thai-Swedish Assembly Co.,Ltd.'),
(N'TSE', N'บริษัท ทรีเอส เอ็นจิเนียริ่ง แอนด์ ซัพพลาย จำกัด', N'บริษัท ทรีเอส เอ็นจิเนียริ่ง แอนด์ ซัพพลาย จำกัด'),
(N'TSSM', N'ห้างหุ้นส่วนจำกัด ที เอส เอส เม็ททัล (ประเทศไทย)', N'ห้างหุ้นส่วนจำกัด ที เอส เอส เม็ททัล (ประเทศไทย)'),
(N'TTAT', N'TOYOTOMI AUTO PARTS (THAILAND) CO., LTD.', N'บริษัท โตโยโตมิ ออโต้ พาร์ท (ประเทศไทย) จำกัด'),
(N'TTMET', N'TOYOTA TSUSHO M&E (THAILAND) CO.,LTD.', N'บริษัท โตโยต้า ทูโช เอ็ม แอนด์ อี (ประเทศไทย) จำกัด'),
(N'TTTC', N'TOYOTA TSUSHO (THAILAND) CO.,LTD.', N'Toyota Tsusho (Thailand) Co.,Ltd.'),
(N'UD', N'UD TRUCKS CORPORATION', N'UD Trucks Corporation'),
(N'UDTC', N'UD TRUCKS CORPORATION ACCOUNTING & COMPANY CONTROL PTP.', N'UD Trucks Corporation Accounting & Company Control PtP.'),
(N'UDTI', N'UD TRUCKS INDIA PRIVATE LIMITED.', N'UD Trucks India Private Limited.'),
(N'UDTS', N'UD TRUCKS SINGAPORE (PTE.) LTD.', N'UD TRUCKS SINGAPORE (PTE.) LTD.'),
(N'VDB', N'VOLVO DO BRASIL VEICULOS LTDA.', N'VOLVO DO BRASIL VEICULOS LTDA.'),
(N'VECV', N'VE COMMERCIAL VEHICLES LIMITED', N'VE commercial Vehicles Limited'),
(N'VPA', N'VISTA PRO AUTOMOTIVE', N'Vista Pro Automotive'),
(N'VRR', N'บริษัท วิริยะรุ่งเรืองรีไซเคิล จำกัด', N'บริษัท วิริยะรุ่งเรืองรีไซเคิล จำกัด'),
(N'VVP', N'VOLVO PARTS (SHANGHAI) CO.,LTD.', N'Volvo Parts (Shanghai) Co.,Ltd.'),
(N'VVTC', N'VOLVO TRUCK CORPORATION', N'Volvo Truck Corporation'),
(N'WIL', N'วิไลวรรณ์ ชัยกันย์', N'วิไลวรรณ์ ชัยกันย์'),
(N'WIT', N'นายวิทยา สงนางรอง', N'นายวิทยา สงนางรอง'),
(N'WN', N'คุณ วารินทร์ ภาคภูมิ', N'คุณ วารินทร์ ภาคภูมิ'),
(N'WTL', N'WORLDTECLASER COMPANY LIMITED.', N'บริษัท เวิลด์เทคเลเซอร์ จำกัด'),
(N'YIT', N'YAHATA INDUSTRY (THAILAND) CO.,LTD', N'บริษัท ยาฮาตะ อินดัสตรี (ประเทศไทย) จำกัด'),
(N'ZFA', N'ZF AUTOMOTIVE SAFETY SYSTEMS (THAILAND) CO.,LTD.', N'บริษัท แซดเอฟ ออโตโมทีฟ เซฟตี้ ซิสเต็มส์ (ไทยแลนด์) จำกัด'),
(N'ZFP', N'ZF PASSIVE SAFETY SYSTEMS (THAILAND) CO., LTD.', N'บริษัท แซดเอฟ พาสซีฟ เซฟตี้ ซิสเต็มส์ (ไทยแลนด์) จำกัด');

DECLARE @fillExisting BIT = 0;   -- 1 = also fill empty names of existing customers (needs approval: changes existing rows)
BEGIN TRAN;
IF @fillExisting = 1
BEGIN
-- save the old values of rows this script will change (first run only)
INSERT INTO Master.Customers_Bak78 (CustomerID, CustomerName, CustomerNameThai)
SELECT c.CustomerID, c.CustomerName, c.CustomerNameThai
FROM Master.Customers c JOIN @erp e ON e.Code = UPPER(LTRIM(RTRIM(c.CustomerCode)))
WHERE ((NULLIF(LTRIM(c.CustomerName), N'') IS NULL AND e.NameEng IS NOT NULL) OR (NULLIF(LTRIM(c.CustomerNameThai), N'') IS NULL AND e.NameThai IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM Master.Customers_Bak78 b WHERE b.CustomerID = c.CustomerID);

UPDATE c SET
    CustomerName     = CASE WHEN NULLIF(LTRIM(c.CustomerName), N'') IS NULL THEN e.NameEng ELSE c.CustomerName END,
    CustomerNameThai = CASE WHEN NULLIF(LTRIM(c.CustomerNameThai), N'') IS NULL THEN e.NameThai ELSE c.CustomerNameThai END,
    UpdatedBy = N'SCRIPT78', UpdatedDate = GETDATE()
FROM Master.Customers c JOIN @erp e ON e.Code = UPPER(LTRIM(RTRIM(c.CustomerCode)))
WHERE (NULLIF(LTRIM(c.CustomerName), N'') IS NULL AND e.NameEng IS NOT NULL) OR (NULLIF(LTRIM(c.CustomerNameThai), N'') IS NULL AND e.NameThai IS NOT NULL);
PRINT CONCAT(N'customers updated: ', @@ROWCOUNT);
END

INSERT INTO Master.Customers (CustomerCode, CustomerName, CustomerNameThai, IsActive, CreatedBy, UpdatedBy)
SELECT e.Code, e.NameEng, e.NameThai, 1, N'SCRIPT78', N'SCRIPT78'
FROM @erp e
WHERE NOT EXISTS (SELECT 1 FROM Master.Customers c WHERE UPPER(LTRIM(RTRIM(c.CustomerCode))) = e.Code);
PRINT CONCAT(N'customers added: ', @@ROWCOUNT);
COMMIT;
GO
SET NOEXEC OFF;
