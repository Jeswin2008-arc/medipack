import Link from "next/link";
import { AlertTriangle, ArrowRight, Bell, CalendarDays, CheckCircle2, Clock, HeartPulse, PackageCheck, Pill, Plus, ShieldCheck, Truck, UserRound } from "lucide-react";
import { PageHeader, StatCard, StatusBadge, EmptyState } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getActiveSubscription, getLinkedCaregiversForPatient, getNotifications, getOrdersForPatient, getPacketsForPatientOnDate, getPatientProfile } from "@/lib/data";
import { runLifecycleJobs } from "@/lib/packets";
import { SLOT_ICON, SLOT_LABEL, addDays, dateLabel, daysBetween, istParts, longDate, timeLabel, todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

function greeting() {
  const hour = Number(istParts().time.slice(0, 2));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function CustomerOverviewPage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  await runLifecycleJobs(db);
  const today = todayIST();
  const [profile, subscription, todayPackets, orders, notifications, caregivers] = await Promise.all([
    getPatientProfile(db, user.id),
    getActiveSubscription(db, user.id),
    getPacketsForPatientOnDate(db, user.id, today),
    getOrdersForPatient(db, user.id),
    getNotifications(db, user.id, 8),
    getLinkedCaregiversForPatient(db, user.id),
  ]);

  const takenToday = todayPackets.filter((p) => p.status === "taken").length;
  const missedToday = todayPackets.filter((p) => p.status === "missed").length;
  const pendingToday = todayPackets.filter((p) => p.status === "pending").length;
  const daysLeft = subscription ? Math.max(0, daysBetween(today, subscription.end_date)) : 0;
  const dayNumber = subscription ? Math.max(1, daysBetween(subscription.start_date, today) + 1) : 0;
  const progress = subscription ? Math.min(100, Math.round((dayNumber / subscription.plan_days) * 100)) : 0;
  const activeOrder = orders.find((o) => o.payment_status === "paid" && o.status !== "delivered") ?? orders.find((o) => o.subscription_id === subscription?.id);
  const firstName = user.full_name.split(" ")[0];
  const unread = notifications.filter((n) => n.is_read === 0).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Patient dashboard"
        title={`${greeting()}, ${firstName}`}
        subtitle={`${longDate(today)}. Here is your medicine routine for today, at a glance.`}
        actions={
          <>
            <Link href="/customer/orders/new" className="btn btn-primary min-h-[48px]"><Plus size={18} /> Start a new plan</Link>
            <Link href="/customer/medicines" className="btn btn-secondary min-h-[48px]"><Pill size={18} /> My medicines</Link>
          </>
        }
      />

      {!subscription && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-sky-mid bg-gradient-to-r from-sky-soft to-white p-5 md:flex-row md:items-center md:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm"><PackageCheck size={24} /></span>
            <div>
              <h2 className="text-lg font-extrabold text-navy">You do not have an active medicine plan</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">Add your medicines and upload a prescription. Then choose a 30, 60 or 90-day plan and a verified pharmacy will pack and deliver your daily packets.</p>
            </div>
          </div>
          <Link href="/customer/orders/new" className="btn btn-primary min-h-[48px] shrink-0">Choose a plan <ArrowRight size={18} /></Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Packets today" value={todayPackets.length} hint={todayPackets.length > 0 ? `${pendingToday} waiting for confirmation` : "No packets scheduled for today"} icon={<PackageCheck size={22} />} />
        <StatCard label="Confirmed today" value={`${takenToday}/${todayPackets.length || 0}`} hint={missedToday > 0 ? `${missedToday} missed — view the safe next step` : "Confirm each dose after you take it"} icon={<CheckCircle2 size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Active plan" value={subscription ? `${subscription.plan_days} days` : "None"} hint={subscription ? `Day ${dayNumber} of ${subscription.plan_days} · ends ${dateLabel(subscription.end_date)}` : "Choose a plan to begin"} icon={<CalendarDays size={22} />} />
        <StatCard label="Days remaining" value={subscription ? daysLeft + 1 : 0} hint={subscription ? "Reorder before the plan ends" : "No active subscription"} icon={<Clock size={22} />} tone="bg-amber-50 text-amber-700" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
            <div>
              <h2 className="text-xl font-extrabold text-navy">Today&apos;s packets</h2>
              <p className="mt-0.5 text-sm text-slate-600">{longDate(today)} · confirm each packet after you take it.</p>
            </div>
            <Link href="/customer/packets" className="btn btn-soft btn-sm min-h-[42px] self-start sm:self-auto">Open daily packets <ArrowRight size={16} /></Link>
          </div>
          {todayPackets.length === 0 ? (
            <div className="p-5 md:p-6">
              <EmptyState
                icon={<PackageCheck size={24} />}
                title={activeOrder && activeOrder.status !== "delivered" ? "Your next order is on the way" : "No packets scheduled today"}
                text={activeOrder && activeOrder.status !== "delivered" ? `Order ${activeOrder.order_number} is currently "${activeOrder.status.replaceAll("_", " ")}". Today's packets will appear here after delivery.` : "When a delivered plan covers today, your morning, afternoon and night packets will appear here with their timings and confirmation buttons."}
                action={<Link href={orders.length > 0 ? "/customer/orders" : "/customer/orders/new"} className="btn btn-primary">{orders.length > 0 ? "Track my order" : "Choose a plan"}</Link>}
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {todayPackets.map((packet) => (
                <li key={packet.id} className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-soft text-2xl" aria-hidden="true">{SLOT_ICON[packet.slot]}</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[1.05rem] font-extrabold text-navy">{SLOT_LABEL[packet.slot]} Packet</h3>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-600">{timeLabel(packet.scheduled_time)} IST</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${packet.status === "taken" ? "bg-mint text-green-dark" : packet.status === "missed" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-800"}`}>{packet.status.charAt(0).toUpperCase() + packet.status.slice(1)}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{(packet.items ?? []).map((item) => `${item.medicine_name} — ${item.quantity} tablet${item.quantity === 1 ? "" : "s"}`).join(" · ")}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{packet.packet_number} · Total {packet.total_tablets ?? 0} tablets · Expiry {dateLabel(packet.expiry_date)}</p>
                    </div>
                  </div>
                  <div className="shrink-0 pl-0 sm:pl-4">
                    {packet.status === "pending" && (
                      <ActionButton action="packet.confirm" payload={{ packetId: packet.id }} className="btn btn-green min-h-[48px] w-full sm:w-auto" busyText="Confirming…"><CheckCircle2 size={18} /> Confirm dose</ActionButton>
                    )}
                    {packet.status === "taken" && <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-green-dark"><CheckCircle2 size={18} /> Taken</span>}
                    {packet.status === "missed" && <Link href="/customer/packets" className="btn btn-secondary min-h-[48px] text-rose-800"><AlertTriangle size={17} /> View safe next step</Link>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="bg-navy px-5 py-5 text-white md:px-6">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-sky-mid">Your current plan</p>
                {subscription && <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-green-dark">Active</span>}
              </div>
              <p className="mt-2 text-2xl font-extrabold">{subscription ? `${subscription.plan_days}-day medicine plan` : "No active plan"}</p>
              {subscription && <p className="mt-1 text-sm text-sky-soft/80">{dateLabel(subscription.start_date)} → {dateLabel(subscription.end_date)}</p>}
            </div>
            <div className="space-y-4 p-5 md:p-6">
              {subscription ? (
                <>
                  <div>
                    <div className="flex items-center justify-between text-sm font-bold text-slate-600"><span>Day {dayNumber} of {subscription.plan_days}</span><span>{daysLeft + 1} day{daysLeft === 0 ? "" : "s"} left</span></div>
                    <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-brand to-green" style={{ width: `${progress}%` }} /></div>
                  </div>
                  <p className="rounded-2xl bg-mint/70 px-4 py-3 text-sm leading-relaxed text-green-dark"><strong>Refill reminder:</strong> Renew before {dateLabel(subscription.end_date)} so your next packets arrive without a gap.</p>
                </>
              ) : (
                <p className="text-sm leading-relaxed text-slate-600">Choose a plan to start receiving labelled morning, afternoon and night packets.</p>
              )}
              {activeOrder && (
                <div className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-navy">{activeOrder.order_number}</p>
                    <StatusBadge status={activeOrder.status} />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{activeOrder.packaging_status ?? "Status will update as the pharmacy works on your order."}</p>
                </div>
              )}
              <div className="flex flex-col gap-2.5">
                <Link href={subscription ? "/customer/orders" : "/customer/orders/new"} className="btn btn-primary min-h-[48px] w-full">{subscription ? "Renew or view orders" : "Choose a plan"} <ArrowRight size={18} /></Link>
                <Link href="/customer/medicines" className="btn btn-secondary min-h-[48px] w-full"><Plus size={18} /> Add or edit medicines</Link>
              </div>
            </div>
          </section>

          <section className="card p-5 md:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><HeartPulse size={20} className="text-green" /> Care team</h2>
              <Link href="/customer/profile" className="link text-sm">Manage</Link>
            </div>
            {profile?.emergency_contact_name && (
              <div className="mt-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Emergency contact</p>
                <p className="mt-0.5 font-extrabold text-navy">{profile.emergency_contact_name}</p>
                <p className="text-slate-600">{profile.emergency_contact_phone}</p>
              </div>
            )}
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Linked caregivers</p>
              {caregivers.length === 0 ? (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">No caregiver linked yet. Share your caregiver code <strong className="font-mono text-navy">{profile?.caregiver_code}</strong> with a family member.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {caregivers.map((cg) => (
                    <li key={cg.id} className="flex items-center gap-2.5 text-sm"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-mint text-xs font-extrabold text-green-dark">{cg.full_name.charAt(0)}</span><span><span className="block font-bold text-navy">{cg.full_name}</span><span className="text-xs text-slate-500">{cg.email}</span></span></li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      <section id="notifications" className="card p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><Bell size={20} className="text-brand" /> Notifications &amp; reminders {unread > 0 && <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-extrabold text-white">{unread} new</span>}</h2>
            <p className="mt-1 text-sm text-slate-600">Reminders, refill alerts, subscription updates and missed-dose messages appear here.</p>
          </div>
          {unread > 0 && <ActionButton action="notification.read" payload={{ all: true }} className="btn btn-secondary btn-sm" busyText="Marking…">Mark all as read</ActionButton>}
        </div>
        {notifications.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No notifications yet.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {notifications.map((n) => (
              <li key={n.id} className={`rounded-2xl border px-4 py-3.5 ${n.is_read === 0 ? "border-sky-mid bg-sky-soft/50" : "border-slate-200 bg-white"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-[0.97rem] font-extrabold text-navy">{n.title}</p>
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-slate-500">{dateLabel(n.created_at.slice(0, 10))}</span>
                    {n.is_read === 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-extrabold uppercase tracking-wider text-white">New</span>}
                  </div>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{n.message}</p>
                <div className="mt-2 flex flex-wrap items-center gap-4">
                  {n.link && <Link href={n.link} className="link text-sm">Open</Link>}
                  {n.is_read === 0 && <ActionButton action="notification.read" payload={{ id: n.id }} className="text-sm font-bold text-brand underline underline-offset-2" busyText="Marking…" refresh>Mark as read</ActionButton>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-2xl border border-mint-strong bg-mint/70 px-4 py-3.5 text-sm leading-relaxed text-green-dark">
        <ShieldCheck size={19} className="mt-0.5 shrink-0" />
        <span>MediPack does not recommend medicines or change treatment. If a dose is missed, do not take an extra dose. Follow the prescription or contact a healthcare professional if you are unsure. <Link href="/customer/support" className="font-extrabold underline">Contact support</Link> for help with your plan.</span>
      </div>
    </div>
  );
}
