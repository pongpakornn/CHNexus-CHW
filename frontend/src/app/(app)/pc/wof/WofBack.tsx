import Link from "next/link";

// ↩ BACK: same pill as the SYSTEMS back button in the shell (chevron + label, hover slide / press / focus ring); used by every WOF page
export function WofBack({ href, className = "" }: { href: string; className?: string }) {
  return (
    <Link href={href} className={`wof-back ${className}`} aria-label="BACK" title="BACK">
      <svg viewBox="0 0 24 24" className="wof-back-ic" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m14 6-6 6 6 6" />
      </svg>
      <span>BACK</span>
    </Link>
  );
}
