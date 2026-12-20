import Link from "next/link";
import { PageBody } from "@/components/layout/Page";
import { Reveal } from "@/components/motion/Reveal";

// 🚚 DELIVERY & LOGISTICS PLANNING: banner image + system cards · new module = add a card to CARDS
const CARDS = [{ href: "/logistics/delivery", name: "Delivery Schedule", sub: "Monthly Customer Delivery · PLAN / ACTL / BAL / STOCK", art: "/images/systems/logistics.webp", color: "#0369a1" }];

export default function Page() {
  return (
    <PageBody>
      <section className="sys-stage" data-reveal="own">
        {/* นนท์ 2026-12-21: the banner already carries the title + Thai line, so it replaces the text hero */}
        <Reveal i={0}>
          <h1 className="sr-only">Delivery &amp; Logistics Planning</h1>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logistics/logistics-banner.webp"
            alt="Delivery & Logistics Planning - วางแผนการจัดส่ง บริหารโลจิสติกส์อย่างมีประสิทธิภาพ"
            width={1677}
            height={938}
            draggable={false}
            className="block h-auto w-full rounded-2xl border border-line/60 object-cover shadow-sm max-h-[380px] object-[0%_42%]"
          />
        </Reveal>
        <div className="sys-grid">
          {CARDS.map((c, i) => (
            <Link key={c.href} href={c.href} className="sys-card" style={{ "--i": i, "--c": c.color } as React.CSSProperties}>
              <span className="sys-art" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.art} alt="" />
              </span>
              <span className="sys-tx">
                <b>{c.name}</b>
                <span>{c.sub}</span>
              </span>
              <span className="sys-go" aria-hidden>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </PageBody>
  );
}
