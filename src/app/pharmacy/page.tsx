import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Bell, CheckCircle2, ClipboardCheck, Clock, FileCheck2, PackageCheck, ShieldAlert, ShieldCheck, Store, Truck, Upload } from "lucide-react";
import { PageHeader, StatCard, StatusBadge, EmptyState } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getNotifications, getOrdersForPharmacy, getPharmacyByUserId } from "@/lib/data";
import { ORDER_STATUS_LABEL, dateLabel, dateTimeLabel, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Pharmacy overview" };

const PENDING_STEPS = [
  { icon: Store, title: "Register your pharmacy", text: "Add your pharmacy name, licence number and contact details." },
  { icon: Upload, title: "Upload your licence", text: "Add a clear photo or PDF of your pharmacy licence in Pharmacy & Licence." },
  { icon: ClipboardCheck, title: "Wait for admin approval", text: "A MediPack administrator checks your licence before your pharmacy can receive orders." },
  { icon: PackageCheck, title: "Start receiving orders", text: "Once approved, paid customer orders appear here for prescription review and packing." },
];

export default async function PharmacyOverviewPage() {
  const user = await requireUser(["pharmacy"]);
  const db = await getDb();
  const pharmacy = await getPharmacyByUserId(db, user.id);
  const notifications = await getNotifications(db, user.id, 8);
  const unread = notifications.filter((n) => n.is_read === 0).length;

  if (!pharmacy || pharmacy.status !== "approved") {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Pharmacy partner dashboard"
          title={pharmacy?.status === "rejected" ? "Pharmacy registration needs changes" : "Pharmacy approval pending"}
          subtitle="Your dashboard will unlock customer orders after a MediPack administrator approves your pharmacy licence."
          actions={<Link href="/pharmacy/profile" className="btn btn-primary min-h-[48px]"><Upload size={18} /> {pharmacy?.licence_document_key ? "Update licence details" : "Upload licence"}</Link>}
        />
        {!pharmacy ? (
          <div className="card p-6"><EmptyState icon={<Store size={26} />} title="Pharmacy profile not found" text="Your account exists but no pharmacy record is attached. Please contact MediPack support." /></div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-5">
              <div className={`rounded-3xl border p-5 md:p-6 ${pharmacy.status === "rejected" ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}>
                <div className="flex items-start gap-3.5">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${pharmacy.status === "rejected" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>{pharmacy.status === "rejected" ? <ShieldAlert size={24} /> : <Clock size={24} />}</span>
                  <div>
                    <h2 className="text-xl font-extrabold text-navy">{pharmacy.name}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">
                      {pharmacy.status === "rejected"
                        ? <>Your registration was not approved. <strong>Reason:</strong> {pharmacy.rejection_reason || "Please check your licence details and resubmit."} Update your licence information and upload a clear document to request review again.</>
                        : pharmacy.licence_document_key
                          ? "Your licence has been submitted and is waiting for administrator review. You can log in at any time to check the status. You will get a notification when a decision is made."
                          : "Your account is created, but no licence document is on file yet. Upload a clear photo or PDF of your pharmacy licence so an administrator can review it."}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-white/80 px-3 py-1.5 font-bold text-navy">Licence: {pharmacy.licence_number}</span>
                      <span className={`rounded-full px-3 py-1.5 font-extrabold ${pharmacy.licence_document_key ? "bg-mint text-green-dark" : "bg-rose-100 text-rose-800"}`}>{pharmacy.licence_document_key ? "Licence document uploaded" : "Licence document missing"}</span>
                    </div>
                  </div>
                </div>
                <Link href="/pharmacy/profile" className="btn btn-primary mt-5 min-h-[48px]"><Upload size={18} /> {pharmacy.licence_document_key ? "Review or update licence" : "Upload licence now"}</Link>
              </div>

              <section className="card p-5 md:p-6">
                <h2 className="text-xl font-extrabold text-navy">How approval works</h2>
                <ol className="mt-4 space-y-4">
                  {PENDING_STEPS.map((step, index) => {
                    const Icon = step.icon;
                    const done = index === 0 || (index === 1 && Boolean(pharmacy.licence_document_key));
                    return (
                      <li key={step.title} className="flex items-start gap-3.5">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${done ? "bg-mint text-green-dark" : "bg-slate-100 text-slate-500"}`}>{done ? <CheckCircle2 size={20} /> : <Icon size={20} />}</span>
                        <div>
                          <p className="font-extrabold text-navy">{index + 1}. {step.title}</p>
                          <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.text}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>

            <aside className="space-y-5">
              <section className="card p-5 md:p-6">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ShieldCheck size={20} className="text-green" /> Partner rules</h2>
                <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
                  <li>• Prescription verification is mandatory before dispensing.</li>
                  <li>• Enter real batch numbers and expiry dates. Do not use a batch that expires before the plan ends.</li>
                  <li>• Pack only the medicines listed on the verified prescription.</li>
                  <li>• Never recommend medicines, change a dose or advise an extra dose after a missed packet.</li>
                  <li>• Contact the patient through the order page if anything is unclear.</li>
                </ul>
              </section>
              <section className="card p-5 md:p-6">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><Bell size={19} className="text-brand" /> Notifications {unread > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">{unread}</span>}</h2>
                {notifications.length === 0 ? <p className="mt-3 text-sm text-slate-500">No notifications yet.</p> : (
                  <ul className="mt-3 space-y-2.5">
                    {notifications.map((n) => (
                      <li key={n.id} className={`rounded-2xl border px-4 py-3 ${n.is_read === 0 ? "border-sky-mid bg-sky-soft/50" : "border-slate-200"}`}>
                        <p className="text-sm font-extrabold text-navy">{n.title}</p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{n.message}</p>
                        <p className="mt-1 text-xs text-slate-500">{dateTimeLabel(n.created_at)}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {unread > 0 && <div className="mt-3"><ActionButton action="notification.read" payload={{ all: true }} className="btn btn-secondary btn-sm" busyText="Marking…">Mark all as read</ActionButton></div>}
              </section>
            </aside>
          </div>
        )}
      </div>
    );
  }

  const orders = await getOrdersForPharmacy(db, pharmacy.id);
  const newOrders = orders.filter((o) => o.status === "prescription_verification_pending");
  const toPack = orders.filter((o) => ["prescription_verified", "packaging_in_progress"].includes(o.status));
  const inTransit = orders.filter((o) => ["ready_for_dispatch", "out_for_delivery"].includes(o.status));
  const delivered = orders.filter((o) => o.status === "delivered");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pharmacy partner dashboard"
        title={pharmacy.name}
        subtitle="Review prescriptions, record medicine batches, prepare daily packets and move each order through to delivery. Prescription verification is always required before dispensing."
        actions={<Link href="/pharmacy/orders" className="btn btn-primary min-h-[48px]">All customer orders <ArrowRight size={18} /></Link>}
      />

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-mint-strong bg-mint/70 px-4 py-3 text-sm font-semibold text-green-dark">
        <BadgeCheck size={19} /> Approved partner · Licence {pharmacy.licence_number} · {[pharmacy.city, pharmacy.state].filter(Boolean).join(", ")}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="New orders for review" value={newOrders.length} hint="Paid orders waiting for prescription verification" icon={<FileCheck2 size={22} />} tone="bg-amber-50 text-amber-700" />
        <StatCard label="To pack / batch entry" value={toPack.length} hint="Verified prescriptions that need batches and packets" icon={<PackageCheck size={22} />} />
        <StatCard label="Ready or out for delivery" value={inTransit.length} hint="Awaiting dispatch or delivery confirmation" icon={<Truck size={22} />} tone="bg-indigo-50 text-indigo-700" />
        <StatCard label="Delivered orders" value={delivered.length} hint="Completed deliveries in your pharmacy" icon={<CheckCircle2 size={22} />} tone="bg-mint text-green-dark" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6">
            <div>
              <h2 className="text-xl font-extrabold text-navy">Orders needing attention</h2>
              <p className="mt-0.5 text-sm text-slate-600">Open an order to review its prescription and continue the workflow.</p>
            </div>
            <Link href="/pharmacy/orders" className="btn btn-soft btn-sm min-h-[42px]">View all</Link>
          </div>
          {orders.length === 0 ? (
            <div className="p-5 md:p-6"><EmptyState icon={<PackageCheck size={26} />} title="No paid orders yet" text="When a customer pays for a plan, the order appears here for prescription verification. You will also get a notification." /></div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {orders.slice(0, 6).map((order) => (
                <li key={order.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-extrabold text-navy">{order.order_number}</p>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{order.patient_name} · {order.plan_days ?? 30}-day plan · {dateLabel(order.created_at.slice(0, 10))}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Prescription: {order.prescription_status === "verified" ? "Verified" : order.prescription_status === "rejected" ? "Needs attention" : "Pending review"} · {order.packet_count ?? 0} packets generated · {inr(order.total_amount)} paid</p>
                  </div>
                  <Link href={`/pharmacy/orders/${order.id}`} className="btn btn-primary btn-sm min-h-[44px] shrink-0">Open order <ArrowRight size={15} /></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-5">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ShieldCheck size={20} className="text-green" /> Dispensing safety</h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
              <li>• Verify the prescription before any batch entry or packing.</li>
              <li>• Record real batch numbers and expiry dates. Expiry must be on or after the plan end date.</li>
              <li>• Pack only medicines listed on the verified prescription, with the exact dose.</li>
              <li>• Never tell a patient to take an extra dose after a missed packet.</li>
              <li>• Print labels and check the QR code on every packet before dispatch.</li>
            </ul>
          </section>
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><Bell size={19} className="text-brand" /> Recent notifications {unread > 0 && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-extrabold text-white">{unread}</span>}</h2>
            {notifications.length === 0 ? <p className="mt-3 text-sm text-slate-500">No notifications yet.</p> : (
              <ul className="mt-3 space-y-2.5">
                {notifications.slice(0, 5).map((n) => (
                  <li key={n.id} className={`rounded-2xl border px-4 py-3 ${n.is_read === 0 ? "border-sky-mid bg-sky-soft/50" : "border-slate-200"}`}>
                    <div className="flex items-start justify-between gap-2"><p className="text-sm font-extrabold text-navy">{n.title}</p><span className="shrink-0 text-[0.68rem] text-slate-500">{dateLabel(n.created_at.slice(0, 10))}</span></div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
            {unread > 0 && <div className="mt-3"><ActionButton action="notification.read" payload={{ all: true }} className="btn btn-secondary btn-sm" busyText="Marking…">Mark all as read</ActionButton></div>}
          </section>
          <div className="rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3 text-xs leading-relaxed text-navy-700">
            Status flow: {Object.values(ORDER_STATUS_LABEL).join(" → ")}.
          </div>
        </aside>
      </div>
    </div>
  );
}
