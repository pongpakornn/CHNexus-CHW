import "./splash.css";
import { SPLASH_SCRIPT } from "./splashScript";
import { APP_NAME, COMPANY_EN, COMPANY_TH } from "@/lib/edition";

// 🚀 Splash Screen ตอนเปิดเว็บ (วางเป็นลูกตัวแรกของ <body> ใน app/layout.tsx)
//   Server Component: markup มากับ HTML เลย -> เห็นทันที ก่อน JS ของ Next โหลด
//   สคริปต์แก้ class ของกล่องนี้ก่อน React เริ่ม = suppressHydrationWarning (React ไม่แตะกล่องนี้อีก)
export function Splash() {
  return (
    <>
      <div id="chr-splash" aria-hidden suppressHydrationWarning>
        <div className="cs-center">
          <div className="cs-logo-wrap">
            <div className="cs-ring cs-ring-2" />
            <div className="cs-ring cs-ring-1" />
            <div className="cs-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/app-192.png" alt="" />
            </div>
          </div>
          <div className="cs-title">
            {APP_NAME.split("").map((ch, i) => (
              <span key={i} className={ch === "-" ? "cs-dash" : undefined} style={{ animationDelay: `${380 + i * 55}ms` }}>
                {ch}
              </span>
            ))}
          </div>
          <div className="cs-sub">{COMPANY_EN}</div>
          <div className="cs-th">{COMPANY_TH}</div>
          <div className="cs-bar">
            <i id="cs-fill" suppressHydrationWarning />
          </div>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
    </>
  );
}
