import type { Metadata } from "next";
import Link from "next/link";
import { CalendarCheck, CreditCard, FileText, Wallet } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAllPayments, getAllSubscriptions } from "@/lib/data";
import { dateLabel, dateTimeLabel, inr, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "Subscriptions & payments" };
export const dynamic = "force-dynamic";

const SUB_TONE: Record<string, string> = {
  active: "bg-mint text-green-dark",
  pending: "bg-amber-100 text-amber-800",
  expired: "bg-slate-200 text-slate-600",
  cancelled: "bg-rose-100 text-rose-800",
};

export default async function AdminSubscriptionsPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const [subscriptions, payments] = await Promise.all([getAllSubscriptions(db), getAllPayments(db)]);
  const today = todayIST();
  const active = subscriptions.filter((s) => s.status === "active" && s.end_date >= today);
  const paid = payments.filter((p) => p.status === "paid");
  const demoPaid = paid.filter((p) => p.method === "demo");
  const revenue = paid.reduce((sum, p) => sum + Number(p.amount), 0);
  const pendingPayments = payments.filter((p) => p.status === "created");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Finance & subscriptions"
        title="Subscriptions & Payments"
        subtitle="Monitor plan status, renewal dates, payment records and invoices. Demo payments are marked clearly. Razorpay payment details appear when live keys are configured."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active subscriptions" value={active.length} hint={`${subscriptions.length} subscriptions in total`} icon={<CalendarCheck size={22} />} />
        <StatCard label="Successful payments" value={paid.length} hint={`${demoPaid.length} demo · ${paid.length - demoPaid.length} Razorpay`} icon={<CreditCard size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Collected revenue" value={inr(revenue)} hint="Sum of successful payments" icon={<Wallet size={22} />} tone="bg-amber-50 text-amber-700" />
        <StatCard label="Pending payments" value={pendingPayments.length} hint="Orders awaiting payment or retry" icon={<FileText size={22} />} tone="bg-indigo-50 text-indigo-700" />
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-5 md:px-6">
          <h2 className="text-xl font-extrabold text-navy">Subscriptions</h2>
          <p className="mt-0.5 text-sm text-slate-600">Every 30, 60 or 90-day plan attached to a customer order.</p>
        </div>
        {subscriptions.length === 0 ? (
          <div className="p-6"><EmptyState icon={<CalendarCheck size={26} />} title="No subscriptions yet" text="Customer plans will appear here." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 980 }}>
              <thead><tr><th>Patient</th><th>Plan</th><th>Period</th><th>Status</th><th>Packaging fee</th><th>Delivery fee</th><th>Created</th></tr></thead>
              <tbody>
                {subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="font-bold text-navy">{sub.patient_name ?? sub.patient_user_id}</td>
                    <td><span className="rounded-full bg-sky-soft px-2.5 py-1 text-xs font-extrabold text-navy-700">{sub.plan_days}-day plan</span></td>
                    <td>{dateLabel(sub.start_date)} → {dateLabel(sub.end_date)}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${SUB_TONE[sub.status] ?? "bg-slate-100 text-slate-600"}`}>{sub.status === "active" && sub.end_date < today ? "Past end date" : sub.status.charAt(0).toUpperCase() + sub.status.slice(1)}</span></td>
                    <td>{inr(sub.packaging_fee)}</td>
                    <td>{sub.delivery_fee === 0 ? "Free" : inr(sub.delivery_fee)}</td>
                    <td>{dateLabel(sub.created_at.slice(0, 10))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-5 md:px-6">
          <h2 className="text-xl font-extrabold text-navy">Payments &amp; invoices</h2>
          <p className="mt-0.5 text-sm text-slate-600">Payment attempts, gateway references, status and invoice links.</p>
        </div>
        {payments.length === 0 ? (
          <div className="p-6"><EmptyState icon={<CreditCard size={26} />} title="No payments yet" text="Payment records appear here after checkout starts." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 1050 }}>
              <thead><tr><th>Order</th><th>Patient</th><th>Amount</th><th>Method</th><th>Gateway reference</th><th>Status</th><th>Paid at</th><th>Invoice</th></tr></thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="font-extrabold text-navy">{payment.order_number}</td>
                    <td>{payment.patient_name}</td>
                    <td className="font-bold text-navy">{inr(payment.amount)}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${payment.method === "demo" ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>{payment.method === "demo" ? "Demo payment" : "Razorpay"}</span></td>
                    <td><span className="font-mono text-xs text-slate-600">{payment.gateway_payment_id ?? payment.gateway_order_id ?? "—"}</span></td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${payment.status === "paid" ? "bg-mint text-green-dark" : payment.status === "failed" ? "bg-rose-100 text-rose-800" : payment.status === "refunded" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800"}`}>{payment.status}</span></td>
                    <td>{payment.paid_at ? dateTimeLabel(payment.paid_at) : "—"}</td>
                    <td>{payment.status === "paid" ? <Link href={`/print/invoice/${payment.order_id}`} target="_blank" className="link inline-flex items-center gap-1 text-xs"><FileText size={13} /> {payment.invoice_number}</Link> : payment.invoice_number ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
