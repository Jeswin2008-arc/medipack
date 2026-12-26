import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, BadgeCheck, HeartPulse, ShieldCheck, Truck } from "lucide-react";
import { Logo } from "./Logo";

export function AuthShell({
  title,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[#f4f9fd] lg:grid lg:grid-cols-[0.92fr_1.08fr]">
      <aside className="relative hidden overflow-hidden bg-navy px-10 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-14">
        <div className="grid-pattern absolute inset-0 opacity-30" aria-hidden="true" />
        <div className="absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-brand/30 blur-3xl" aria-hidden="true" />
        <div className="relative">
          <Logo light />
          <div className="mt-16 max-w-md">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-mid">MediPack</p>
            <h2 className="mt-4 text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-[2.9rem]">Never miss your medicines again.</h2>
            <p className="mt-5 text-lg leading-relaxed text-sky-soft/80">Labelled morning, afternoon and night packets. Verified pharmacies. Home delivery. One simple routine for you and your family.</p>
          </div>
        </div>
        <div className="relative space-y-4">
          {[
            { icon: ShieldCheck, title: "Pharmacist-verified prescriptions", text: "No packet is prepared before a licensed professional checks it." },
            { icon: BadgeCheck, title: "QR-coded daily packets", text: "Scan any packet to see its label, contents and expiry details." },
            { icon: Truck, title: "Home delivery you can track", text: "Follow every order from the pharmacy to your door." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-sky-mid"><Icon size={21} /></span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-sky-soft/70">{text}</p>
              </div>
            </div>
          ))}
          <p className="flex items-start gap-2 pt-2 text-xs leading-relaxed text-sky-soft/55">
            <HeartPulse size={15} className="mt-0.5 shrink-0" /> MediPack does not recommend medicines or change treatment. Always follow your doctor&apos;s prescription.
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 md:px-10 lg:px-14">
          <div className="lg:hidden"><Logo /></div>
          <Link href="/" className="ml-auto inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold text-navy-700 hover:bg-sky-soft"><ArrowLeft size={17} /> Back to home</Link>
        </div>
        <div className={`flex flex-1 items-start justify-center px-4 pb-12 pt-4 md:px-10 lg:items-center lg:pt-0 ${wide ? "lg:px-10" : "lg:px-14"}`}>
          <div className={`w-full ${wide ? "max-w-2xl" : "max-w-[470px]"}`}>
            <h1 className="text-3xl font-extrabold tracking-tight text-navy md:text-[2.2rem]">{title}</h1>
            {subtitle && <p className="mt-2.5 text-[1.02rem] leading-relaxed text-slate-600">{subtitle}</p>}
            <div className="mt-7">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
