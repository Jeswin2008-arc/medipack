import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bell, CalendarDays, CheckCircle2, Phone, ShieldCheck, UserPlus, Users } from "lucide-react";
import { PageHeader, EmptyState, StatCard } from "@/components/ui";
import { CaregiverLinkForm } from "@/components/CaregiverPanel";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getActiveSubscription, getLinkedPatients, getMissedPacketsForCaregiver, getNotifications, getPacketsForPatientOnDate } from "@/lib/data";
import { runLifecycleJobs } from "@/lib/packets";
import { SLOT_ICON, SLOT_LABEL, dateLabel, daysBetween, timeLabel, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "Family overview" };

export default async function CaregiverOverviewPage() {
  const user = await requireUser(["caregiver"]);
  const db = await getDb();
  await runLifecycleJobs(db);
  const today = todayIST();
  const [patients, notifications, missed] = await Promise.all([getLinkedPatients(db, user.id), getNotifications(db, user.id, 10), getMissedPacketsForCaregiver(db, user.id)]);
  const unread = notifications.filter((n) => n.is_read === 0).length;
  const patientData = await Promise.all(
    patients.map(async (patient) => {
      const [packets, subscription] = await Promise.all([getPacketsForPatientOnDate(db, patient.patient_user_id, today), getActiveSubscription(db, patient.patient_user_id)]);
      return { patient, packets, subscription, missedCount: missed.filter((m) => m.patient_user_id === patient.patient_user_id).length };
    }),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Family / caregiver dashboard"
        title="Family overview"
        subtitle="See today's packets for the people you care for. You are notified when a scheduled dose is not confirmed. You cannot change medicines or confirm doses for the patient."
        actions={<Link href="/caregiver/alerts" className="btn btn-secondary min-h-[46px]"><Bell size={17} /> Alerts {unread > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">{unread}</span>}</Link>}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Linked patients" value={patients.length} hint="Family members who shared their caregiver code" icon={<Users size={22} />} />
        <StatCard label="Packets today" value={patientData.reduce((sum, d) => sum + d.packets.length, 0)} hint="Across all linked patients" icon={<CalendarDays size={22} />} tone="bg-sky-soft text-brand" />
        <StatCard label="Unread alerts" value={unread} hint="Missed-dose alerts and dose confirmations" icon={<Bell size={22} />} tone="bg-amber-50 text-amber-700" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-5">
          {patientData.length === 0 ? (
            <div className="card p-6">
              <EmptyState icon={<Users size={26} />} title="Link a family member to get started" text="Ask the patient for the caregiver code shown in their Profile & Caregiver page. Enter it in the form to link their account. You will then see their daily packets and alerts here." />
            </div>
          ) : (
            patientData.map(({ patient, packets, subscription, missedCount }) => {
              const taken = packets.filter((p) => p.status === "taken").length;
              const slotMap = new Map(packets.map((p) => [p.slot, p]));
              return (
                <article key={patient.connection_id} className="card overflow-hidden">
                  <div className="flex flex-col gap-4 border-b border-slate-100 px-5 py-5 md:flex-row md:items-start md:justify-between md:px-6">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-navy p-3 text-lg font-extrabold text-white">{patient.full_name.charAt(0)}</span>
                      <div>
                        <h2 className="text-xl font-extrabold text-navy">{patient.full_name}</h2>
                        <p className="mt-0.5 text-sm text-slate-600">{[patient.age ? `${patient.age} years` : null, [patient.city, patient.state].filter(Boolean).join(", ") || null].filter(Boolean).join(" · ") || "Patient"}</p>
                        {patient.contact_number && <a href={`tel:${patient.contact_number.replace(/\s/g, "")}`} className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"><Phone size={15} /> {patient.contact_number}</a>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link href={`/caregiver/patients/${patient.patient_user_id}`} className="btn btn-primary min-h-[44px]">Open daily packets <ArrowRight size={17} /></Link>
                    </div>
                  </div>
                  <div className="grid gap-5 p-5 md:grid-cols-[1fr_0.85fr] md:p-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">Today · {dateLabel(today)}</h3>
                        <span className="text-sm font-bold text-navy">Confirmed {taken}/{packets.length || 0}</span>
                      </div>
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                        {(["morning", "afternoon", "night"] as const).map((slot) => {
                          const packet = slotMap.get(slot);
                          return (
                            <div key={slot} className={`rounded-2xl border px-3.5 py-3 ${!packet ? "border-dashed border-slate-200 bg-slate-50" : packet.status === "taken" ? "border-mint-strong bg-mint/60" : packet.status === "missed" ? "border-rose-200 bg-rose-50" : "border-sky-mid bg-sky-soft/50"}`}>
                              <p className="text-sm font-extrabold text-navy"><span aria-hidden="true">{SLOT_ICON[slot]}</span> {SLOT_LABEL[slot]}</p>
                              {packet ? (
                                <>
                                  <p className="mt-0.5 text-xs font-semibold text-slate-500">{timeLabel(packet.scheduled_time)} · {packet.total_tablets} tablets</p>
                                  <p className={`mt-1.5 text-xs font-extrabold ${packet.status === "taken" ? "text-green-dark" : packet.status === "missed" ? "text-rose-800" : "text-sky-800"}`}>{packet.status === "taken" ? "✓ Taken" : packet.status === "missed" ? "Missed" : "Pending"}</p>
                                </>
                              ) : (
                                <p className="mt-1 text-xs text-slate-500">No packet scheduled</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">Plan status</h3>
                      {subscription ? (
                        <>
                          <p className="mt-1.5 font-extrabold text-navy">{subscription.plan_days}-day plan · {Math.max(1, daysBetween(subscription.start_date, today) + 1)} of {subscription.plan_days} days</p>
                          <p className="mt-0.5 text-sm text-slate-600">Ends {dateLabel(subscription.end_date)}</p>
                          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.round(((daysBetween(subscription.start_date, today) + 1) / subscription.plan_days) * 100))}%` }} /></div>
                        </>
                      ) : (
                        <p className="mt-1.5 text-sm text-slate-600">No active medicine plan.</p>
                      )}
                      {missedCount > 0 && <p className="mt-3 rounded-xl bg-rose-100 px-3 py-2 text-xs font-extrabold text-rose-800">{missedCount} missed dose{missedCount === 1 ? "" : "s"} in history</p>}
                    </div>
                  </div>
                </article>
              );
            })
          )}

          {notifications.length > 0 && (
            <section className="card p-5 md:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><Bell size={20} className="text-brand" /> Recent alerts</h2>
                <Link href="/caregiver/alerts" className="link text-sm">View all</Link>
              </div>
              <ul className="mt-4 space-y-2.5">
                {notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className={`rounded-2xl border px-4 py-3.5 ${n.is_read === 0 ? "border-sky-mid bg-sky-soft/50" : "border-slate-200"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-navy">{n.title}</p>
                      <span className="text-xs text-slate-500">{dateLabel(n.created_at.slice(0, 10))}</span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{n.message}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><UserPlus size={21} className="text-brand" /> Link another patient</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Enter the caregiver code shown on the patient&apos;s Profile &amp; Caregiver page.</p>
            <div className="mt-4"><CaregiverLinkForm /></div>
          </section>

          <section className="rounded-2xl border border-mint-strong bg-mint/70 p-5 text-sm leading-relaxed text-green-dark">
            <h3 className="flex items-center gap-2 font-extrabold text-green-dark"><ShieldCheck size={19} /> Safe missed-dose support</h3>
            <p className="mt-2">When a dose is not confirmed within 60 minutes, you receive an alert. <strong>Never advise an extra dose.</strong> Ask the patient to follow the prescription or contact a healthcare professional if you are unsure.</p>
          </section>

          <section className="card p-5 text-sm leading-relaxed text-slate-600">
            <h3 className="font-extrabold text-navy">What you can and cannot do</h3>
            <ul className="mt-2.5 space-y-2">
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> View medicines, packets, deliveries and alerts</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> Download or print the medicine schedule</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> Receive missed-dose notifications</li>
              <li className="flex items-start gap-2"><span className="mt-0.5 shrink-0 font-extrabold text-rose-600">✕</span> Cannot change medicines, place orders or confirm doses for the patient</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
