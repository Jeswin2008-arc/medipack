import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Clock, Download, Phone, Printer, QrCode, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getLinkedPatients, getPacketsForPatientOnDate } from "@/lib/data";
import { runLifecycleJobs } from "@/lib/packets";
import { SLOTS, SLOT_ICON, SLOT_LABEL, cn, dateLabel, packetStatusLabel, timeLabel, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "Daily packets" };
export const dynamic = "force-dynamic";

const SLOT_BAR: Record<string, string> = { morning: "bg-amber-400", afternoon: "bg-brand", night: "bg-indigo-500" };

export default async function CaregiverPatientPacketsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser(["caregiver"]);
  const { id } = await params;
  const query = await searchParams;
  const db = await getDb();
  await runLifecycleJobs(db);
  const patients = await getLinkedPatients(db, user.id);
  const patient = patients.find((p) => p.patient_user_id === id);
  if (!patient) notFound();

  const today = todayIST();
  const dates = (
    await db
      .prepare(
        `SELECT DISTINCT dp.packet_date FROM daily_packets dp JOIN orders o ON o.id = dp.order_id
         JOIN caregiver_connections cc ON cc.patient_user_id = dp.patient_user_id AND cc.status = 'active'
         WHERE cc.caregiver_user_id = ? AND dp.patient_user_id = ? AND o.status = 'delivered'
         ORDER BY dp.packet_date LIMIT 400`,
      )
      .bind(user.id, id)
      .all<{ packet_date: string }>()
  ).results.map((r) => r.packet_date);
  const requested = typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : "";
  const fallback = dates.includes(today) ? today : [...dates].reverse().find((d) => d <= today) ?? dates[0] ?? today;
  const date = requested || fallback;
  const packets = await getPacketsForPatientOnDate(db, id, date);
  const index = dates.indexOf(date);
  const prev = index > 0 ? dates[index - 1] : null;
  const next = index >= 0 && index < dates.length - 1 ? dates[index + 1] : null;
  const bySlot = new Map(packets.map((p) => [p.slot, p]));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Read-only family view"
        title={`${patient.full_name}'s daily packets`}
        subtitle="You can view packets and alerts for your linked family member. Only the patient can confirm a dose, and only a pharmacy can change or prepare packets."
        actions={
          <>
            <Link href="/caregiver" className="btn btn-secondary min-h-[46px]"><ArrowLeft size={17} /> Family overview</Link>
            {patient.contact_number && <a href={`tel:${patient.contact_number.replace(/\s/g, "")}`} className="btn btn-primary min-h-[46px]"><Phone size={17} /> Call {patient.full_name.split(" ")[0]}</a>}
          </>
        }
      />

      <div className="card flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between md:p-5">
        <div className="flex items-center gap-2.5">
          {prev ? <Link href={`/caregiver/patients/${id}?date=${prev}`} className="btn btn-secondary btn-sm min-h-[44px]" aria-label="Previous packet date"><ArrowLeft size={18} /></Link> : <button type="button" disabled className="btn btn-secondary btn-sm min-h-[44px] opacity-50"><ArrowLeft size={18} /></button>}
          <div className="min-w-0 text-center md:min-w-[200px]">
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">Packets for</p>
            <p className="truncate text-lg font-extrabold text-navy">{dateLabel(date)}</p>
          </div>
          {next ? <Link href={`/caregiver/patients/${id}?date=${next}`} className="btn btn-secondary btn-sm min-h-[44px]" aria-label="Next packet date"><ArrowRight size={18} /></Link> : <button type="button" disabled className="btn btn-secondary btn-sm min-h-[44px] opacity-50"><ArrowRight size={18} /></button>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/caregiver" className="sr-only">Back</Link>
          <Link href={date === today ? `/caregiver/patients/${id}` : `/caregiver/patients/${id}?date=${today}`} className="btn btn-soft btn-sm min-h-[42px]">Today</Link>
          <a href={`/api/export/schedule?patient=${id}`} className="btn btn-secondary btn-sm min-h-[42px]"><Download size={15} /> Schedule CSV</a>
          <Link href={`/print/schedule?patient=${id}`} target="_blank" className="btn btn-secondary btn-sm min-h-[42px]"><Printer size={15} /> Print schedule</Link>
        </div>
      </div>

      {packets.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-soft text-brand"><CalendarDays size={30} /></span>
          <h2 className="mt-4 text-xl font-extrabold text-navy">No delivered packets on this date</h2>
          <p className="mt-2 max-w-md text-[0.98rem] leading-relaxed text-slate-600">Choose another date from the plan, or open today&apos;s packets. Packets appear after the pharmacy delivers the order.</p>
          <Link href={`/caregiver/patients/${id}`} className="btn btn-primary mt-5">Open today&apos;s packets</Link>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-3">
          {SLOTS.map((slot) => {
            const packet = bySlot.get(slot);
            if (!packet) {
              return (
                <section key={slot} className="flex min-h-[220px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-white/60 p-6 text-center">
                  <span className="text-3xl" aria-hidden="true">{SLOT_ICON[slot]}</span>
                  <h2 className="mt-2 text-lg font-extrabold text-navy">{SLOT_LABEL[slot]} packet</h2>
                  <p className="mt-1 text-sm text-slate-500">No {SLOT_LABEL[slot].toLowerCase()} medicine is scheduled for this date.</p>
                </section>
              );
            }
            return (
              <article key={packet.id} className="card flex flex-col overflow-hidden">
                <div className={cn("h-2 w-full", SLOT_BAR[slot])} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">{patient.full_name} · Day {packet.day_number}</p>
                      <h2 className="mt-1 text-xl font-extrabold text-navy">{SLOT_LABEL[slot]} Packet</h2>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-extrabold text-brand"><Clock size={16} /> {timeLabel(packet.scheduled_time)} IST</p>
                    </div>
                    <span className={cn("rounded-full px-3 py-1 text-xs font-extrabold", packet.status === "taken" ? "bg-mint text-green-dark" : packet.status === "missed" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-800")}>{packetStatusLabel(packet.status)}</span>
                  </div>
                  <p className="mt-3 break-all rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-extrabold text-navy">{packet.packet_number}</p>
                  <ul className="mt-3 flex-1 space-y-2.5">
                    {(packet.items ?? []).map((item) => (
                      <li key={item.id} className="rounded-xl border border-slate-100 px-3.5 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[0.95rem] font-extrabold text-navy">{item.medicine_name}</p>
                            <p className="text-xs font-semibold text-slate-500">{item.strength} · {item.food_relation === "before" ? "Before food" : "After food"}</p>
                          </div>
                          <span className="shrink-0 text-sm font-extrabold text-navy-700">{item.quantity} tablet{item.quantity === 1 ? "" : "s"}</span>
                        </div>
                        {item.special_instructions && <p className="mt-1.5 text-xs leading-relaxed text-amber-900">{item.special_instructions}</p>}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-navy px-4 py-3 text-white"><span className="text-sm font-bold text-sky-mid">Total in packet</span><span className="text-lg font-extrabold">{packet.total_tablets ?? 0} tablets</span></div>
                  <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-mint/70 px-3 py-2 font-extrabold text-navy"><BadgeCheck size={15} className="text-green-dark" /> Verified prescription</span>
                    <span className="rounded-xl bg-slate-50 px-3 py-2 font-semibold text-slate-600">Expires {dateLabel(packet.expiry_date)}</span>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">Packed by {packet.pharmacy_name ?? "verified pharmacy"} · {packet.order_number}</p>
                  <Link href={`/verify/${packet.qr_token}`} target="_blank" className="link mt-2 inline-flex items-center gap-1.5 text-xs"><QrCode size={14} /> Open QR verification page</Link>
                  {packet.status === "missed" && (
                    <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-relaxed text-rose-900">
                      <strong>Missed dose.</strong> Do not take an extra dose. Follow the prescription or contact a healthcare professional if you are unsure.
                    </div>
                  )}
                  {packet.status === "pending" && <p className="mt-4 rounded-2xl bg-sky-soft px-3.5 py-3 text-sm font-semibold text-navy-700">Waiting for {patient.full_name.split(" ")[0]} to confirm this dose.</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-2xl border border-mint-strong bg-mint/70 px-4 py-3.5 text-sm leading-relaxed text-green-dark">
        <ShieldCheck size={19} className="mt-0.5 shrink-0" /> This is a read-only view. Caregivers cannot change medicines, confirm doses, or place orders. If the patient needs help confirming a packet, assist them on their own device.
      </div>
    </div>
  );
}
