"use client";

import { Reveal } from "@/components/motion/Reveal";
import { APP_NAME } from "@/lib/edition";

const TITLE = ["NEW PRODUCT", "INTRODUCTION"];

// 🖼 NPI banner: launcher-hero text (kicker, word-by-word title, bar, Thai line) over the left of the image · height 220 desktop / 180 tablet / 132 phone
export function ProjectBanner() {
  let w = 0;
  return (
    <Reveal i={0}>
      <div className="relative h-[132px] overflow-hidden rounded-2xl border border-line/60 shadow-sm sm:h-[180px] lg:h-[220px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/npi/npi-banner.webp" alt="" className="size-full object-cover object-right" draggable={false} />
        <div aria-hidden className="absolute inset-y-0 left-0 w-[78%] bg-[linear-gradient(90deg,rgb(255_255_255/0.92)_0%,rgb(255_255_255/0.75)_55%,transparent_100%)] sm:w-[60%]" />
        <div className="absolute inset-y-0 left-0 flex max-w-[75%] items-center pl-4 sm:max-w-[55%] sm:pl-7 lg:pl-9">
        <div className="sys-hero-tx !py-0">
          <small className="!mb-1 !text-[9px] sm:!text-[11px]">{APP_NAME.toUpperCase()} · NPI · SPTT</small>
          <h1 className="!text-[19px] sm:!text-[26px] lg:!text-[34px]" style={{ fontWeight: 800, lineHeight: 1.12, letterSpacing: "-0.02em", color: "#172b6b" }}>
            {TITLE.map((line) => (
              <span key={line} className="sys-line">
                {line.split(" ").map((word) => (
                  <span key={word} className="sys-word" style={{ "--w": w++ } as React.CSSProperties}>{word}</span>
                ))}
              </span>
            ))}
          </h1>
          <i aria-hidden className="!my-2 sm:!my-3" />
          <p className="!text-[11px] max-sm:hidden sm:!text-[14px] lg:!text-[15px]">ระบบติดตามความพร้อมโมเดลใหม่ (SPTT)</p>
        </div>
        </div>
      </div>
    </Reveal>
  );
}

// ✨ NEW PROJECT: the ProjectDevHub "New Project" button (indigo gradient, sparkle that turns on hover) in house motion (transform / shadow only)
export function NewProjectButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex h-11 items-center justify-center gap-2.5 rounded-xl bg-[linear-gradient(135deg,#6366f1,#4f46e5)] px-5 text-[13px] font-extrabold uppercase tracking-wide text-white shadow-[0_4px_14px_rgba(79,70,229,0.35)] transition-[transform,box-shadow] duration-[450ms] [transition-timing-function:var(--ease-drop)] hover:-translate-y-0.5 hover:scale-[1.02] hover:shadow-[0_8px_20px_rgba(79,70,229,0.5)] active:translate-y-0 active:scale-[0.98] max-sm:w-full"
    >
      <svg viewBox="0 0 24 24" className="size-5 transition-transform duration-[450ms] [transition-timing-function:var(--ease-drop)] group-hover:rotate-90" fill="currentColor" aria-hidden>
        <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z" />
        <path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8z" opacity=".8" />
      </svg>
      NEW PROJECT
    </button>
  );
}
