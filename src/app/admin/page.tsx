import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, CalendarCheck, ChartColumn, CheckCircle2, ClipboardList, CreditCard, FileCheck2, MessageSquareWarning, PackageCheck, ShieldCheck, Users } from "lucide-react";
import { PageHeader, StatCard, StatusBadge, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAdminStats, getAllAuditLogs, getAllOrders, getAllPharmacies, getAllSubscriptions } from "@/lib/data";
import { ORDER_STATUS_LABEL, dateLabel, dateTimeLabel, inr, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "Admin overview" };
export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const [stats, orders, pharmacies, subscriptions, audits] = await Promise.all([
    getAdminStats(db),
    getAllOrders(db),
    getAllPharmacies(db),
    getAllSubscriptions(db),
    getAllAuditLogs(db, 8),
  ]);
  const today = todayIST();
  const pendingPharmacies = pharmacies.filter((p) => p.status === "pending");
  const statusCounts = Object.keys(ORDER_STATUS_LABEL).map((status) => ({ status, count: orders.filter((o) => o.status === status).length }));
  const maxStatus = Math.max(1, ...statusCounts.map((s) => s.count));
  const planCounts = [30, 60, 90].map((days) => ({ days, count: subscriptions.filter((s) => s.plan_days === days).length }));
  const maxPlan = Math.max(1, ...planCounts.map((p) => p.count));
  const paidPayments = orders.filter((o) => o.payment_status === "paid");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administrator dashboard"
        title="Platform overview"
        subtitle={`Monitor customers, pharmacy partners, prescriptions, orders, subscriptions and deliveries across MediPack. Today is ${dateLabel(today)} (IST).`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered patients" value={stats.customers} hint="Customer accounts on the platform" icon={<Users size={22} />} />
        <StatCard label="Approved pharmacies" value={stats.pharmacies} hint={`${stats.pendingPharmacies} waiting for approval`} icon={<Building2 size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Paid orders" value={stats.orders} hint={`${stats.delivered} delivered · ${stats.pendingVerification} awaiting prescription review`} icon={<ClipboardList size={22} />} tone="bg-indigo-50 text-indigo-700" />
        <StatCard label="Total revenue" value={inr(stats.revenue)} hint="Sum of successful payments (demo + gateway)" icon={<CreditCard size={22} />} tone="bg-amber-50 text-amber-700" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active subscriptions" value={stats.activePlans} hint="Plans with status active and not past end date" icon={<CalendarCheck size={22} />} />
        <StatCard label="Prescription reviews pending" value={stats.pendingVerification} hint="Paid orders waiting for a pharmacist" icon={<FileCheck2 size={22} />} tone="bg-amber-50 text-amber-700" />
        <StatCard label="Open complaints" value={stats.openComplaints} hint="Customer messages not yet resolved" icon={<MessageSquareWarning size={22} />} tone="bg-rose-50 text-rose-700" />
        <StatCard label="Missed packets (all time)" value={stats.missedToday} hint="Doses not confirmed within 60 minutes" icon={<AlertTriangle size={22} />} tone="bg-rose-50 text-rose-700" />
      </div>

      {pendingPharmacies.length > 0 && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-amber-200 bg-amber-50 p-5 md:flex-row md:items-center md:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-amber-700 shadow-sm"><Building2 size={24} /></span>
            <div>
              <h2 className="text-lg font-extrabold text-navy">{pendingPharmacies.length} pharmacy licence{pendingPharmacies.length === 1 ? "" : "s"} waiting for approval</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{pendingPharmacies.map((p) => p.name).join(", ")}. Review the licence document before you approve or reject.</p>
            </div>
          </div>
          <Link href="/admin/pharmacies" className="btn btn-primary min-h-[46px] shrink-0">Review pharmacies <ArrowRight size={17} /></Link>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6">
            <div>
              <h2 className="text-xl font-extrabold text-navy">Recent orders</h2>
              <p className="mt-0.5 text-sm text-slate-600">Monitor prescription verification and fulfilment across pharmacy partners.</p>
            </div>
            <Link href="/admin/orders" className="btn btn-soft btn-sm min-h-[42px]">All orders</Link>
          </div>
          {orders.length === 0 ? (
            <div className="p-6"><EmptyState icon={<ClipboardList size={26} />} title="No orders yet" text="Paid customer orders will appear here." /></div>
          ) : (
            <div className="table-wrap" style={{ border: 0 }}>
              <table className="data-table" style={{ minWidth: 860 }}>
                <thead><tr><th>Order</th><th>Patient</th><th>Pharmacy</th><th>Amount</th><th>Prescription</th><th>Order status</th></tr></thead>
                <tbody>
                  {orders.slice(0, 6).map((order) => (
                    <tr key={order.id}>
                      <td><p className="font-extrabold text-navy">{order.order_number}</p><p className="mt-0.5 text-xs text-slate-500">{dateLabel(order.created_at.slice(0, 10))}</p></td>
                      <td className="font-semibold text-navy">{order.patient_name}</td>
                      <td>{order.pharmacy_name ?? "Unassigned"}</td>
                      <td className="font-bold text-navy">{inr(order.total_amount)}</td>
                      <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${order.prescription_status === "verified" ? "bg-mint text-green-dark" : order.prescription_status === "rejected" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>{order.prescription_status === "verified" ? "Verified" : order.prescription_status === "rejected" ? "Needs attention" : "Pending"}</span></td>
                      <td><StatusBadge status={order.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-6">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ChartColumn size={20} className="text-brand" /> Analytics</h2>
            <div className="mt-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Paid orders by status</p>
              <ul className="mt-2.5 space-y-2.5">
                {statusCounts.map(({ status, count }) => (
                  <li key={status}>
                    <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-600"><span>{ORDER_STATUS_LABEL[status]}</span><span className="font-extrabold text-navy">{count}</span></div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand" style={{ width: `${(count / maxStatus) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Subscriptions by plan length</p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {planCounts.map(({ days, count }) => (
                  <div key={days} className="rounded-2xl bg-slate-50 p-3 text-center">
                    <p className="text-2xl font-extrabold text-navy">{count}</p>
                    <p className="mt-0.5 text-xs font-bold text-slate-500">{days}-day plans</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-green" style={{ width: `${(count / maxPlan) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ShieldCheck size={20} className="text-green" /> Payments summary</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between"><dt className="text-slate-600">Paid orders</dt><dd className="font-extrabold text-navy">{paidPayments.length}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-slate-600">Total collected</dt><dd className="font-extrabold text-navy">{inr(stats.revenue)}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-slate-600">Pending payment</dt><dd className="font-extrabold text-navy">{orders.filter((o) => o.payment_status === "pending").length}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-slate-600">Delivered</dt><dd className="font-extrabold text-navy">{stats.delivered}</dd></div>
            </dl>
            <Link href="/admin/subscriptions" className="link mt-4 inline-flex items-center gap-1.5 text-sm">Open subscriptions &amp; payments <ArrowRight size={15} /></Link>
          </section>
        </div>
      </div>

      <section className="card p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><ShieldCheck size={21} className="text-green" /> Recent audit trail</h2>
        <p className="mt-1 text-sm text-slate-600">Important actions are recorded with the user, time and order or record reference.</p>
        {audits.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No audit entries yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {audits.map((log) => (
              <li key={log.id} className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div>
                  <p className="text-sm font-extrabold text-navy">{log.action.replaceAll(".", " · ")}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{log.details}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{log.actor_name ?? "System"} · {log.entity_type}{log.entity_id ? ` ${log.entity_id}` : ""}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-500">{dateTimeLabel(log.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
