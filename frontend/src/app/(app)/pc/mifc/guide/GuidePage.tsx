"use client";

import { useState } from "react";
import { Card, PageBody, PageHeader } from "@/components/layout/Page";

// 📖 MIFC GUIDE: collapsible groups (first one open). Text matches CHR-Nexus: login user = the person, auto refresh, no local mode.
const GROUPS: { title: string; steps: { title: string; items: string[] }[] }[] = [
  {
    title: "เริ่มต้น",
    steps: [
      {
        title: "สร้าง MIFC ใหม่ (หน้าตาราง)",
        items: [
          "เมนู MIFC SYSTEMS → กดปุ่ม \"เพิ่ม MIFC\" (ต้องมีสิทธิ์เพิ่ม)",
          "กรอกชื่อ MIFC, Line, Part No., Part Name, ประเภท (Initial / Before / After / Future) แล้วกด \"สร้าง MIFC\"",
          "รหัส MIFC เว้นว่างได้ ระบบจะสร้างให้อัตโนมัติ เช่น MIFC-2026-0001",
          "ปุ่ม Action ท้ายแถว: ดู Flow · แก้ไขข้อมูล · ลบ — ระบบบันทึกชื่อผู้ใช้ที่ล็อกอินเป็นผู้สร้าง / ผู้แก้ไขให้เอง ไม่ต้องกรอกชื่อ",
        ],
      },
    ],
  },
  {
    title: "สร้างแผนผัง",
    steps: [
      {
        title: "สร้าง Flow แบบลากวาง",
        items: [
          "คลิกที่แถวในตาราง → เปิดหน้า Canvas (ถ้ายังไม่มี Flow จะเข้าโหมดแก้ไขอัตโนมัติ และมีปุ่ม \"โหลดตัวอย่าง MIFC\" ให้ลองดู)",
          "ลากสัญลักษณ์จากแถบเครื่องมือด้านซ้ายมาวาง (มือถือ / iPad: กดปุ่มสีแดง แล้วแตะสัญลักษณ์) — มีครบตาม Legend: PDS, PW/PI/e/Temp/Signal K/B, Post ทั้ง 5 แบบ, Stock, Store, Kanban Box/Chute, คน, รถเข็น, โฟล์คลิฟท์, รถบรรทุก CH, คอมพิวเตอร์ ฯลฯ",
          "หมวด \"รูปทรง / ข้อความ\" มีสี่เหลี่ยม วงกลม วงรี ข้าวหลามตัด หกเหลี่ยม ดาว (Lead time Day) กล่องคำพูด เอกสาร ลูกศร เส้นแบ่งโซน ปรับสีพื้น สีขอบ เส้นประ และตัวอักษรได้",
          "ดับเบิลคลิกที่สัญลักษณ์เพื่อพิมพ์ข้อความได้ทันที · เลือกหลายชิ้น (Shift+ลาก) แล้วใช้แถบจัดตำแหน่ง ชิดซ้าย / กึ่งกลาง / เว้นระยะเท่ากัน",
          "Ctrl+Z ย้อนกลับ · Ctrl+Y ทำซ้ำ · Ctrl+D ทำสำเนา · Delete ลบ · Ctrl+S บันทึก",
        ],
      },
    ],
  },
  {
    title: "Action & Test Run",
    steps: [
      {
        title: "กำหนดจุดที่ 1 → จุดที่ 2",
        items: [
          "เลือกประเภทเส้นที่ด้านบนของแถบเครื่องมือก่อน (Push, การไหลของวัสดุ, Pull, ข้อมูลเส้นประ, ข้อมูลอิเล็กทรอนิกส์, คัมบัง, ขนส่ง และประเภทที่เพิ่มเองในหน้า เครื่องมือ)",
          "ชี้เมาส์ที่สัญลักษณ์ จะเห็นจุดวงกลมสีแดง → กดค้างที่ \"จุดที่ 1\" แล้วลากไปปล่อยที่ \"จุดที่ 2\" = ได้ลูกศรพร้อมเลขขั้นตอน",
          "หรือแท็บ \"ลำดับ Flow\" → \"เลือกจุดจาก Canvas\" คลิกจุดที่ 1 แล้วจุดที่ 2 / หรือเลือกจาก dropdown แล้วกด \"เพิ่ม\"",
          "คลิกลูกศร → \"ตัววิ่งตามเส้น\" เลือก คนเดิน / คนยกของ / คนเข็นรถ / รถลากพาเลท / โฟล์คลิฟท์ / รถบรรทุก / กล่อง / คัมบัง / เอกสาร / สัญญาณ และตั้งเวลาวิ่งต่อเส้นได้",
          "ปุ่ม ↑↓ เลื่อนลำดับ · \"เรียงอัตโนมัติ\" เรียงตามทิศลูกศร (เส้นที่แยกจากจุดเดียวกันจะวิ่งพร้อมกัน) · ปุ่มโซ่ให้เส้นวิ่งพร้อมกับขั้นก่อนหน้า",
        ],
      },
      {
        title: "Test Run",
        items: [
          "กด \"Test Run\": ตัววิ่งเด้งขึ้นที่จุดที่ 1 → เคลื่อนไปตามเส้น (เส้นสีแดงค่อย ๆ ถูกวาด) → เด้งเมื่อถึงจุดที่ 2 แล้วไปขั้นถัดไป",
          "กด \"Step\" เพื่อ Test Run ทีละขั้น: วิ่ง 1 ขั้นแล้วรอ — ปุ่ม → / Space = ขั้นถัดไป · ← = ย้อนกลับ · ปุ่มวนซ้ำ = เล่นขั้นนี้ใหม่ · \"รันต่อ\" = วิ่งที่เหลืออัตโนมัติ · Esc = ปิด",
          "ในแท็บ \"ลำดับ Flow\" กด ▶ สีเขียวหน้ารายการ เพื่อเล่นเฉพาะขั้นนั้น (ใช้ได้ทั้งโหมดแก้ไขและโหมดแสดงผล)",
          "ส่วน \"ตรวจสอบ Flow\" จะแจ้งลำดับขาด / สัญลักษณ์ที่ยังไม่เชื่อม",
        ],
      },
    ],
  },
  {
    title: "บันทึก & Export",
    steps: [
      {
        title: "บันทึก / แสดงผล / แก้ไข / Export",
        items: [
          "กด \"บันทึก\" → บันทึกลงฐานข้อมูลและแสดง LIVE FLOW วนลูปต่อเนื่อง (มีจุดไหลบนทุกเส้น ปิดได้ในตั้งค่า)",
          "กด \"แก้ไข Flow\" → Flow หยุดชั่วคราวและเข้าโหมดแก้ไข แก้เสร็จกดบันทึกอีกครั้ง (ต้องมีสิทธิ์แก้ไข)",
          "ปุ่ม PDF → ไฟล์ A3 แนวนอน มีหัวกระดาษ MIFC (Line / Part No / Part Name), ช่อง ISSUED / REVIEWED / APPROVED, แผนภาพ และตาราง Lead Time · ปุ่มรูปภาพ → PNG",
          "ปุ่มตาราง (Lead Time) แสดงสรุป Information / Process / Stock Lead Time แบบเดียวกับไฟล์ Excel",
        ],
      },
    ],
  },
  {
    title: "เครื่องมือ",
    steps: [
      {
        title: "Symbol Library และ Flow Line Types (เมนู เครื่องมือ)",
        items: [
          "แท็บ SYMBOLS = สัญลักษณ์ทั้งหมดจัดตามหมวด · แท็บ FLOW LINES = ประเภทเส้นเชื่อม · ค้นหาด้วยชื่อหรือรหัสได้",
          "ผู้มีสิทธิ์แก้ไข: ADD เพิ่มสัญลักษณ์ของตัวเอง (อัปโหลดรูป PNG / JPG / WEBP ไม่เกิน 2 MB) หรือเพิ่มประเภทเส้น (ลายเส้น / ความหนา / ลูกศร / สี)",
          "EDIT แก้ชื่อ / หมวด / ค่าเส้น และเปลี่ยนหรือเอารูปออกได้ — ของที่มากับระบบจะสร้างเป็น \"ค่าที่แก้\" (ป้าย EDITED) ไม่กระทบของเดิม",
          "HIDE ซ่อนรายการที่มากับระบบไม่ให้ขึ้นในหน้าสร้างแผนผัง (กด SHOW เพื่อแสดงกลับ) · ผู้มีสิทธิ์ลบ: DELETE ลบรายการที่เพิ่มเอง / \"คืนค่าเดิม\" ล้างค่าที่แก้ของรายการในระบบ",
        ],
      },
    ],
  },
  {
    title: "ใช้งานร่วมกันแบบ Realtime",
    steps: [
      {
        title: "หลายผู้ใช้พร้อมกัน",
        items: [
          "เมื่อมีผู้ใช้อื่นสร้าง / แก้ไข / บันทึก ตารางและ Flow ที่เปิดอยู่จะรีเฟรชเองอัตโนมัติ ไม่ต้องกดโหลดใหม่ (เปลี่ยนเฉพาะรายการที่มีการแก้)",
          "สิทธิ์ใช้งานกำหนดที่ USER MANAGEMENT (PC › MIFC): ดู · เพิ่ม · แก้ไข · ลบ — ทุกการบันทึกมีชื่อผู้ใช้และเวลาใน Activity Log",
          "หากบันทึกชนกัน (มีคนบันทึกก่อนหน้า) ระบบจะแจ้งเตือนเป็นภาษาไทยและให้โหลดเวอร์ชันล่าสุดก่อนแก้ต่อ",
        ],
      },
    ],
  },
];

export default function GuidePage() {
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  return (
    <PageBody>
      <PageHeader icon="/icons/DashboardChart.png" title="MIFC • คู่มือ" subtitle="Material & Information Flow Chart — วิธีใช้งาน" />
      {GROUPS.map((g, gi) => {
        const isOpen = !!open[gi];
        return (
          <Card key={g.title}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen((o) => ({ ...o, [gi]: !o[gi] }))}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/5"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-xs font-extrabold text-white">{gi + 1}</span>
              <span className="text-sm font-extrabold uppercase tracking-wide text-primary">{g.title}</span>
              <svg viewBox="0 0 24 24" className={`ml-auto size-4 text-ink-soft transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="min-h-0 overflow-hidden">
                <div className="space-y-4 border-t border-line/60 px-4 py-3">
                  {g.steps.map((s) => (
                    <section key={s.title}>
                      <h3 className="mb-1.5 text-sm font-bold text-ink">{s.title}</h3>
                      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
                        {s.items.map((i) => (
                          <li key={i}>{i}</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        );
      })}
    </PageBody>
  );
}
