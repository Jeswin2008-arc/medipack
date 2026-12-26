import Link from "next/link";
import { AlertTriangle, ArrowLeft, BadgeCheck, CalendarDays, CheckCircle2, Clock, PackageCheck, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { getDb } from "@/lib/db";
import { getPacketByToken } from "@/lib/data";
import { SLOT_LABEL, dateLabel, longDate, packetStatusLabel, timeLabel, todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f4f9fd]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 md:px-8">
          <Logo />
          <Link href="/verify" className="inline-flex items-center gap-2 text-sm font-bold text-navy-700 hover:text-brand"><ArrowLeft size={16} /> Verify another packet</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-10 md:px-8 md:py-14">{children}</main>
      <footer className="mx-auto max-w-3xl px-4 pb-10 text-center text-xs leading-relaxed text-slate-500">
        MediPack shows this record from its private database. A valid QR code does not replace your doctor&apos;s advice. Do not take a packet if the seal is broken or the expiry date has passed.
      </footer>
    </div>
  );
}

export default async function VerifyPacketPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const packet = await getPacketByToken(db, token);

  if (!packet) {
    return (
      <Frame>
        <div className="card p-8 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-700"><AlertTriangle size={30} /></span>
          <h1 className="mt-5 text-2xl font-extrabold text-navy">We could not verify this code</h1>
          <p className="mx-auto mt-3 max-w-md text-[0.98rem] leading-relaxed text-slate-600">No packet matches this QR code. Check that you scanned the code printed on the MediPack label. If the problem continues, contact the pharmacy printed on your packet or MediPack support.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/verify" className="btn btn-primary">Try another code</Link>
            <Link href="/" className="btn btn-secondary">Go to homepage</Link>
          </div>
        </div>
      </Frame>
    );
  }

  const expired = packet.expiry_date < todayIST();
  const isPlanEnded = Boolean(packet.plan_end && packet.plan_end < todayIST());
  const total = packet.total_tablets ?? 0;

  return (
    <Frame>
      <div className="card overflow-hidden">
        <div className="bg-navy px-6 py-7 text-white md:px-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-mid">MediPack packet verification</p>
              <h1 className="mt-2 text-2xl font-extrabold md:text-3xl">{packet.patient_name} · {SLOT_LABEL[packet.slot]} Packet</h1>
              <p className="mt-1.5 text-sky-soft/80">{longDate(packet.packet_date)} · {timeLabel(packet.scheduled_time)} IST</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-mint px-4 py-2 text-sm font-extrabold text-green-dark"><CheckCircle2 size={18} /> Record found</span>
          </div>
        </div>

        <div className="space-y-6 p-6 md:p-8">
          {expired || isPlanEnded ? (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-rose-900">
              <AlertTriangle size={21} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-extrabold">{expired ? "This packet has passed its expiry date" : "This plan period has ended"}</p>
                <p className="mt-1 text-sm leading-relaxed">Packet expiry: {dateLabel(packet.expiry_date)}. Do not use an expired packet. Contact your pharmacist if you are unsure what to do.</p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-mint-strong bg-mint px-4 py-4 text-green-dark">
              <ShieldCheck size={21} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-extrabold">Packet record is within its labelled period</p>
                <p className="mt-1 text-sm leading-relaxed">Check that the seal is intact before use. Packet expiry: {dateLabel(packet.expiry_date)}.</p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><PackageCheck size={15} /> Packet number</p>
              <p className="mt-1.5 break-all font-extrabold text-navy">{packet.packet_number}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><CalendarDays size={15} /> Day of plan</p>
              <p className="mt-1.5 font-extrabold text-navy">Day {packet.day_number}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><Clock size={15} /> Scheduled time</p>
              <p className="mt-1.5 font-extrabold text-navy">{timeLabel(packet.scheduled_time)}</p>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-extrabold text-navy">Contents of this packet</h2>
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200">
              {(packet.items ?? []).map((item, index) => (
                <div key={item.id} className={`flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${index > 0 ? "border-t border-slate-100" : ""}`}>
                  <div>
                    <p className="font-extrabold text-navy">{item.medicine_name} {item.strength ? <span className="font-semibold text-slate-500">· {item.strength}</span> : null}</p>
                    <p className="text-sm text-slate-500">{item.food_relation === "before" ? "Before food" : "After food"}{item.special_instructions ? ` · ${item.special_instructions}` : ""}</p>
                  </div>
                  <span className="whitespace-nowrap rounded-full bg-sky-soft px-3 py-1.5 text-sm font-extrabold text-navy-700">{item.quantity} tablet{item.quantity === 1 ? "" : "s"}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-right text-base font-extrabold text-navy">Total: {total} tablets</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Prescription verification</p>
              <p className="mt-2 inline-flex items-center gap-2 font-extrabold text-green-dark"><BadgeCheck size={19} /> Verified by pharmacist before packing</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Snapshot taken when this packet was generated.</p>
            </div>
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Packed by</p>
              <p className="mt-2 font-extrabold text-navy">{packet.pharmacy_name ?? "Verified pharmacy partner"}</p>
              <p className="mt-1 text-xs text-slate-500">Order {packet.order_number}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sky-soft px-4 py-3.5">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Dose confirmation status</p>
              <p className="mt-0.5 font-extrabold text-navy">{packetStatusLabel(packet.status)}</p>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-slate-600">Missed a dose? Do not take an extra dose. Follow the prescription or contact a healthcare professional if you are unsure.</p>
          </div>

          <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">QR token: <span className="break-all font-mono">{token}</span>. This page is read-only and does not show prescriptions, delivery address or contact details.</p>
        </div>
      </div>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-secondary">About MediPack</Link>
        <Link href="/login" className="btn btn-primary">Log in to your dashboard</Link>
      </div>
    </Frame>
  );
}
