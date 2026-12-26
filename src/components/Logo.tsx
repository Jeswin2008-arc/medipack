import Link from "next/link";

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#0B2545" />
      <rect x="9" y="18" width="30" height="12" rx="6" fill="#E8F5FF" transform="rotate(-35 9 18)" />
      <rect x="22.5" y="12" width="13" height="11" rx="5.5" fill="#2FA37C" transform="rotate(-35 22.5 12)" />
      <circle cx="35" cy="35" r="9" fill="#1F7AE0" />
      <path d="M35 30.5v9M30.5 35h9" stroke="white" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ href = "/", light = false, compact = false }: { href?: string; light?: boolean; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 shrink-0" aria-label="MediPack home">
      <LogoMark size={compact ? 34 : 40} />
      <span className="leading-none">
        <span className={`block text-[1.35rem] font-extrabold tracking-tight ${light ? "text-white" : "text-navy"}`}>
          Medi<span className={light ? "text-sky-mid" : "text-brand"}>Pack</span>
        </span>
        {!compact && (
          <span className={`mt-1 block text-[0.62rem] font-bold uppercase tracking-[0.16em] ${light ? "text-sky-mid" : "text-slate-500"}`}>
            Medicine plans, packed right
          </span>
        )}
      </span>
    </Link>
  );
}
