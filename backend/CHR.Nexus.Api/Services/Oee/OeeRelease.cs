namespace Nexus.Services;

// 🆕 OEE release notice: change Version + Lines on every OEE release -> each Admin gets ONE chat card per version (claimed in CHR-Nexus OEE.Notices)
//   sent only by a Production API (the .56 pm2 build), never by a dev server, so the notice lands when the release is really live
public static class OeeRelease
{
    public const string Version = "2026-12-13.2";
    public static readonly DateTime Date = new(2026, 12, 13);   // bell shows the release row for ShowDays after this date

    public const int ShowDays = 1;

    public static readonly string[] Lines =
    {
        "ตัวเลขเรียลไทม์ทุกวินาที: นับช่วงสถานะที่ยังเปิดอยู่ (RUN / STOP) จนถึงตอนนี้",
        "ป้าย / ชิปเหตุผลที่เครื่องไม่ผลิต (BREAK DOWN, NO INPUT, ...) บนการ์ดเครื่อง",
        "ปุ่ม EXPORT EXCEL ข้อมูล OEE ตามช่วงวันที่ / กลุ่ม / เครื่อง",
        "กราฟใหม่แบบพรีเมียม + ไฮไลต์สีคราม (indigo) เมื่อค่าเปลี่ยน",
        "แก้การซ้อนทับของ popup / tooltip บนการ์ดและกราฟ",
        "โทนสีใหม่ฟ้า / อำพัน / ชมพูอ่อน แทนเขียวเข้ม"
    };
}
