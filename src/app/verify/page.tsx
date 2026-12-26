import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { VerifyLookup } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Verify a packet" };

export default function VerifyIndexPage() {
  return (
    <div className="min-h-screen bg-[#f4f9fd]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 md:px-8">
          <Logo />
          <Link href="/" className="text-sm font-bold text-navy-700 hover:text-brand">Back to home</Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-12 md:py-20">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Packet verification</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-4xl">Check a MediPack packet</h1>
        <p className="mt-3 text-[1.02rem] leading-relaxed text-slate-600">Every packet has a unique QR code. Scan it with your phone camera, or paste the code printed under the QR, to see the label, contents and expiry details.</p>
        <div className="mt-7"><VerifyLookup /></div>
        <div className="mt-6 rounded-2xl border border-sky-mid bg-white p-5 text-sm leading-relaxed text-slate-600">
          <strong className="text-navy">What this page shows:</strong> patient name, packet date and timing, medicine names, tablet counts, food instructions, pharmacy name, prescription verification status and expiry date. It never shows your address, phone number or prescription file.
        </div>
      </main>
    </div>
  );
}
