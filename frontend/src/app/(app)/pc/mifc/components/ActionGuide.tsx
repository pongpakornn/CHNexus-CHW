"use client";
import { Modal } from "@/components/modals/Modal";

const STEPS: { n: string; title: string; body: string }[] = [
  { n: "1", title: "วางสัญลักษณ์", body: "ลากสัญลักษณ์จากแถบซ้ายมาวางบน Canvas (มือถือ/iPad: กดปุ่มสีแดง แล้วแตะสัญลักษณ์) ดับเบิลคลิกที่สัญลักษณ์เพื่อพิมพ์ชื่อ" },
  { n: "2", title: "เลือกประเภทเส้นก่อนลาก", body: "ด้านบนของแถบซ้ายเลือกเส้นที่จะใช้ เช่น ผลักงาน (Push), การไหลของวัสดุ, ข้อมูล (เส้นประ), คัมบัง, การขนส่ง" },
  { n: "3", title: "สร้าง Action: จุดที่ 1 → จุดที่ 2", body: "เอาเมาส์ไปที่สัญลักษณ์ จะเห็นจุดวงกลมสีแดง 4 ด้าน → กดค้างที่จุดของ 'จุดที่ 1' แล้วลากไปปล่อยที่ 'จุดที่ 2' ระบบจะสร้างลูกศรพร้อมเลขขั้นตอนให้อัตโนมัติ\nหรือไปที่แท็บ 'ลำดับ Flow' → 'เลือกจุดจาก Canvas' แล้วคลิกจุดที่ 1 และจุดที่ 2 ตามลำดับ" },
  { n: "4", title: "เลือกตัววิ่งตามเส้น", body: "คลิกที่ลูกศร → แผง 'คุณสมบัติ' → 'ตัววิ่งตามเส้น' เลือก คนเดิน / คนเข็นรถ / โฟล์คลิฟท์ / รถบรรทุก / กล่อง / คัมบัง / เอกสาร และตั้ง 'เวลาวิ่ง' ได้" },
  { n: "5", title: "จัดลำดับ / วิ่งพร้อมกัน", body: "แท็บ 'ลำดับ Flow' ใช้ลูกศร ↑↓ เลื่อนลำดับ, 'เรียงอัตโนมัติ' เรียงตามทิศทางลูกศร, ปุ่ม 🔗 ให้เส้นวิ่งพร้อมกับขั้นก่อนหน้า (เช่น EDP แยกไป Final R / Final L)" },
  { n: "6", title: "Test Run (ทั้งหมด) หรือ Step (ทีละขั้น)", body: "'Test Run' = วิ่งทุกขั้นต่อเนื่องจนจบ\n'Step' = วิ่งทีละขั้น แล้วรอ — กด ⏭ (หรือปุ่ม → / Space) ไปขั้นถัดไป, ⏮ (←) ย้อนกลับ, ↺ เล่นขั้นนี้ซ้ำ, '▶▶ รันต่อ' ให้วิ่งที่เหลืออัตโนมัติ\nหรือกด ▶ สีเขียวหน้ารายการในแท็บ 'ลำดับ Flow' เพื่อเล่นเฉพาะขั้นนั้น" },
  { n: "7", title: "บันทึก → LIVE FLOW", body: "ถ้าลำดับถูกต้องกด 'บันทึก' ระบบจะแสดง LIVE FLOW วนลูปต่อเนื่อง (กด 'Step' ในโหมดแสดงผลเพื่อดูทีละขั้นได้เช่นกัน) กด 'แก้ไข Flow' เพื่อหยุดและแก้ไข" },
  { n: "8", title: "Export", body: "ในโหมดแสดงผล กดปุ่ม PDF (A3 แนวนอน พร้อมหัวกระดาษและตาราง Lead Time) หรือ PNG" },
];

export function ActionGuide({ onClose, onLoadSample }: { onClose: () => void; onLoadSample?: () => void }) {
  return (
    <Modal
      open
      title="HOW TO USE · ACTION (POINT 1 → POINT 2)"
      wide
      onClose={onClose}
      footer={
        <>
          {onLoadSample && (
            <button className="btn-ghost" onClick={onLoadSample}>
              LOAD SAMPLE MIFC
            </button>
          )}
          <button className="btn bg-accent" onClick={onClose}>
            OK
          </button>
        </>
      }
    >
      <ol className="space-y-3">
        {STEPS.map((s) => (
          <li key={s.n} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-extrabold text-white">{s.n}</span>
            <div>
              <p className="text-sm font-bold text-gray-900">{s.title}</p>
              <p className="text-[13px] leading-relaxed whitespace-pre-line text-gray-600">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-xl bg-sky-50 p-3 text-xs text-sky-900 ring-1 ring-sky-200">
        <b>คีย์ลัด:</b> ระหว่าง Run: → ขั้นถัดไป · ← ย้อนขั้น · Space หยุด/เล่น · Esc ปิด — ทั่วไป: Ctrl+Z ย้อนกลับ · Ctrl+Y ทำซ้ำ · Ctrl+D ทำสำเนา · Delete ลบ · Ctrl+S บันทึก · Shift+ลาก เลือกหลายตัว · ดับเบิลคลิก แก้ข้อความ
      </div>
    </Modal>
  );
}
