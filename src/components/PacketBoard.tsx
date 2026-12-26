"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, CheckCircle2, Clock, PackageCheck, QrCode, ShieldCheck } from "lucide-react";
import { ActionButton } from "./ActionButton";
import { SLOTS, SLOT_ICON, SLOT_LABEL, cn, dateLabel, packetStatusLabel, timeLabel, todayIST } from "@/lib/format";
import type { DailyPacketRow } from "@/lib/types";

const SLOT_STYLES: Record<string, { bar: string; chip: string; iconBg: string }> = {
  morning: { bar: "bg-amber-400", chip: "bg-amber-50 text-amber-900", iconBg: "bg-amber-100" },
  afternoon: { bar: "bg-brand", chip: "bg-sky-soft text-navy-700", iconBg: "bg-sky-100" },
  night: { bar: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-900", iconBg: "bg-indigo-100" },
};

export function PacketBoard({ packets, date, availableDates, patientName }: { packets: DailyPacketRow[]; date: string; availableDates: string[]; patientName: string }) {
  const router = useRouter();
  const today = todayIST();
  const index = availableDates.indexOf(date);
  const prevDate = index > 0 ? availableDates[index - 1] : null;
  const nextDate = index >= 0 && index < availableDates.length - 1 ? availableDates[index + 1] : null;
  const bySlot = new Map(packets.map((packet) => [packet.slot, packet]));

  function go(next: string) {
    router.push(`/customer/packets?date=${next}`);
  }

  return (
    <div className="space-y-6">
      <div className="card flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
        <div className="flex items-center gap-2.5">
          <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" disabled={!prevDate} onClick={() => prevDate && go(prevDate)} aria-label="Previous packet date"><ArrowLeft size={18} /></button>
          <div className="min-w-0 text-center md:min-w-[220px]">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">Packets for</p>
            <p className="truncate text-lg font-extrabold text-navy">{dateLabel(date)}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm min-h-[44px]" disabled={!nextDate} onClick={() => nextDate && go(nextDate)} aria-label="Next packet date"><ArrowRight size={18} /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="packet-date" className="text-sm font-bold text-slate-600">Choose date</label>
          <input
            id="packet-date"
            type="date"
            className="input w-auto py-2.5"
            value={date}
            min={availableDates[0]}
            max={availableDates[availableDates.length - 1]}
            onChange={(e) => e.target.value && go(e.target.value)}
          />
          <button type="button" className="btn btn-soft btn-sm min-h-[44px]" disabled={date === today} onClick={() => go(today)}>Today</button>
        </div>
      </div>

      {packets.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-soft text-brand"><CalendarDays size={30} /></span>
          <h2 className="mt-4 text-xl font-extrabold text-navy">No delivered packets on this date</h2>
          <p className="mt-2 max-w-md text-[0.98rem] leading-relaxed text-slate-600">Choose another date from your plan. Packets appear here after your pharmacy delivers the order.</p>
          <Link href="/customer/orders" className="btn btn-primary mt-5">View plans &amp; orders</Link>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-3">
          {SLOTS.map((slot) => {
            const packet = bySlot.get(slot);
            const style = SLOT_STYLES[slot];
            if (!packet) {
              return (
                <section key={slot} className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-center">
                  <span className="text-3xl" aria-hidden="true">{SLOT_ICON[slot]}</span>
                  <h2 className="mt-3 text-lg font-extrabold text-navy">{SLOT_LABEL[slot]} packet</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">No {SLOT_LABEL[slot].toLowerCase()} medicine is scheduled for this date.</p>
                </section>
              );
            }
            const taken = packet.status === "taken";
            const missed = packet.status === "missed";
            return (
              <article key={packet.id} className="card flex flex-col overflow-hidden">
                <div className={cn("h-2 w-full", style.bar)} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">{patientName} · Day {packet.day_number}</p>
                      <h2 className="mt-1 text-xl font-extrabold text-navy">{SLOT_LABEL[slot]} Packet</h2>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-extrabold text-brand"><Clock size={16} /> {timeLabel(packet.scheduled_time)} IST</p>
                    </div>
                    <span className={cn("rounded-full px-3 py-1 text-xs font-extrabold", taken ? "bg-mint text-green-dark" : missed ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-800")}>{packetStatusLabel(packet.status)}</span>
                  </div>

                  <div className="mt-4 rounded-2xl bg-slate-50 px-3.5 py-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Packet number</p>
                    <p className="mt-0.5 break-all text-sm font-extrabold text-navy">{packet.packet_number}</p>
                  </div>

                  <ul className="mt-4 flex-1 space-y-2.5">
                    {(packet.items ?? []).map((item) => (
                      <li key={item.id} className="rounded-xl border border-slate-100 bg-white px-3.5 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[0.96rem] font-extrabold text-navy">{item.medicine_name}</p>
                            <p className="text-xs font-semibold text-slate-500">{item.strength} · {item.food_relation === "before" ? "Before food" : "After food"}</p>
                          </div>
                          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold", style.chip)}>{item.quantity} tablet{item.quantity === 1 ? "" : "s"}</span>
                        </div>
                        {item.special_instructions && <p className="mt-2 text-xs leading-relaxed text-amber-900">{item.special_instructions}</p>}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-navy px-4 py-3 text-white">
                    <span className="text-sm font-bold text-sky-mid">Total in packet</span>
                    <span className="text-lg font-extrabold">{packet.total_tablets ?? 0} tablets</span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-mint/70 px-3 py-2.5">
                      <dt className="font-bold text-green-dark">Prescription</dt>
                      <dd className="mt-0.5 inline-flex items-center gap-1 font-extrabold text-navy"><BadgeCheck size={14} /> Verified</dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                      <dt className="font-bold text-slate-500">Packet expiry</dt>
                      <dd className="mt-0.5 font-extrabold text-navy">{dateLabel(packet.expiry_date)}</dd>
                    </div>
                  </dl>

                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    <p className="inline-flex items-center gap-1.5"><PackageCheck size={14} /> Packed by {packet.pharmacy_name ?? "verified pharmacy"} · {packet.order_number}</p>
                    <p className="inline-flex items-center gap-1.5"><QrCode size={14} /> <Link href={`/verify/${packet.qr_token}`} target="_blank" className="link">Verify QR label</Link></p>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    {taken ? (
                      <p className="flex items-start gap-2 rounded-2xl bg-mint px-3.5 py-3 text-sm font-semibold text-green-dark"><CheckCircle2 size={18} className="mt-0.5 shrink-0" /> Confirmed{taken && packet.taken_at ? ` on ${dateLabel(packet.taken_at.slice(0, 10))}` : ""}. No action needed.</p>
                    ) : missed ? (
                      <div className="space-y-3">
                        <p className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-relaxed text-rose-900"><strong>Dose not confirmed in time.</strong> Do not take an extra dose. Follow your prescription or contact a healthcare professional if you are unsure.</p>
                        <ActionButton action="packet.confirm" payload={{ packetId: packet.id }} className="btn btn-secondary min-h-[48px] w-full" busyText="Saving…">I took this packet late</ActionButton>
                      </div>
                    ) : (
                      <ActionButton action="packet.confirm" payload={{ packetId: packet.id }} className="btn btn-green min-h-[50px] w-full text-[1.02rem]" busyText="Confirming…">
                        <CheckCircle2 size={19} /> Confirm dose taken
                      </ActionButton>
                    )}
                    <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500"><ShieldCheck size={14} className="mt-0.5 shrink-0" /> Confirm only after you take the packet. Your linked caregiver gets an update.</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
