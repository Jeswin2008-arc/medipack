import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Bell, CheckCircle2 } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getLinkedPatients, getMissedPacketsForCaregiver, getNotifications } from "@/lib/data";
import { runLifecycleJobs } from "@/lib/packets";
import { SLOT_LABEL, dateLabel, dateTimeLabel, safeMissedDoseMessage, timeLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Alerts & notifications" };

const TYPE_STYLE: Record<string, string> = {
  missed: "bg-rose-50 text-rose-800 border-rose-200",
  caregiver: "bg-mint text-green-dark border-mint-strong",
  refill: "bg-amber-50 text-amber-900 border-amber-200",
  subscription: "bg-amber-50 text-amber-900 border-amber-200",
  order: "bg-sky-soft text-navy-700 border-sky-mid",
  general: "bg-slate-50 text-slate-700 border-slate-200",
};

export default async function CaregiverAlertsPage() {
  const user = await requireUser(["caregiver"]);
  const db = await getDb();
  await runLifecycleJobs(db);
  const [notifications, missed, patients] = await Promise.all([getNotifications(db, user.id, 60), getMissedPacketsForCaregiver(db, user.id, 30), getLinkedPatients(db, user.id)]);
  const unread = notifications.filter((n) => n.is_read === 0).length;
  const patientName = (id: string) => patients.find((p) => p.patient_user_id === id)?.full_name ?? "your family member";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Caregiver notifications"
        title="Alerts & Notifications"
        subtitle="Missed-dose alerts, dose confirmations, delivery updates and plan reminders for the people you care for."
        actions={unread > 0 ? <ActionButton action="notification.read" payload={{ all: true }} className="btn btn-secondary min-h-[46px]" busyText="Marking all read…">Mark all as read</ActionButton> : undefined}
      />

      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm leading-relaxed text-rose-900">
        <strong>If a dose was missed, do not give or take an extra dose.</strong> Follow the prescription or contact a healthcare professional if you are unsure. This platform never tells you to double a dose.
      </div>

      <section className="card p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><AlertTriangle size={21} className="text-rose-600" /> Missed doses</h2>
        <p className="mt-1 text-sm text-slate-600">A packet is marked missed when it is not confirmed within 60 minutes of its scheduled time (IST).</p>
        {missed.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={<CheckCircle2 size={24} />} title="No missed doses" text="Every scheduled packet for your linked patients has been confirmed or is still upcoming." />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {missed.map((packet) => {
              const name = packet.patient_name ?? patientName(packet.patient_user_id);
              return (
                <li key={packet.id} className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 md:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-extrabold text-navy">{name} · {SLOT_LABEL[packet.slot]} packet</h3>
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-800">Missed</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-600">{dateLabel(packet.packet_date)} · scheduled {timeLabel(packet.scheduled_time)} IST · {packet.packet_number}</p>
                      <p className="mt-2 text-sm leading-relaxed text-rose-900">{safeMissedDoseMessage(name, SLOT_LABEL[packet.slot].toLowerCase(), packet.packet_date)}</p>
                    </div>
                    <Link href={`/caregiver/patients/${packet.patient_user_id}?date=${packet.packet_date}`} className="btn btn-secondary btn-sm min-h-[42px] shrink-0">Open that day&apos;s packets <ArrowRight size={15} /></Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><Bell size={20} className="text-brand" /> All notifications {unread > 0 && <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-extrabold text-white">{unread} unread</span>}</h2>
        {notifications.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No notifications yet. Missed-dose alerts and dose confirmations will appear here.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {notifications.map((n) => (
              <li key={n.id} className={`rounded-2xl border px-4 py-4 ${n.is_read === 0 ? TYPE_STYLE[n.type] ?? "border-sky-mid bg-sky-soft/50" : "border-slate-200 bg-white"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <p className="text-[0.98rem] font-extrabold text-navy">{n.title}</p>
                    {n.is_read === 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-[0.64rem] font-extrabold uppercase tracking-wider text-white">New</span>}
                  </div>
                  <span className="text-xs text-slate-500">{dateTimeLabel(n.created_at)}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{n.message}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-4">
                  {n.link && <Link href={n.link} className="link text-sm">Open</Link>}
                  {n.is_read === 0 && <ActionButton action="notification.read" payload={{ id: n.id }} className="text-sm font-bold text-brand underline underline-offset-2" busyText="Marking…">Mark as read</ActionButton>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
