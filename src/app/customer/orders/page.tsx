import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { OrdersPanel } from "@/components/OrdersPanel";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getOrdersForPatient, getPaymentsForPatient, getSubscriptionsForPatient } from "@/lib/data";
import { dateLabel, inr } from "@/lib/format";

export const dynamic = "force-dynamic";

const SUB_TONE: Record<string, string> = {
  active: "bg-mint text-green-dark",
  pending: "bg-amber-100 text-amber-800",
  expired: "bg-slate-200 text-slate-600",
  cancelled: "bg-rose-100 text-rose-800",
};

export default async function CustomerOrdersPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const user = await requireUser(["customer"]);
  const params = await searchParams;
  const db = await getDb();
  const [orders, subscriptions, payments] = await Promise.all([
    getOrdersForPatient(db, user.id),
    getSubscriptionsForPatient(db, user.id),
    getPaymentsForPatient(db, user.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Subscriptions & payments"
        title="Plans & Orders"
        subtitle="Choose or renew a plan, pay securely, follow prescription verification, and download invoices. Every order shows its full cost before payment."
        actions={<Link href="/customer/orders/new" className="btn btn-primary min-h-[48px]"><Plus size={18} /> Choose a new plan</Link>}
      />

      <OrdersPanel orders={orders} justPaid={params.paid} />

      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <section className="card p-5 md:p-6">
          <h2 className="text-xl font-extrabold text-navy">Subscription history</h2>
          <p className="mt-1 text-sm text-slate-600">Each plan runs for 30, 60 or 90 days. Renew or reorder from an order card above.</p>
          {subscriptions.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No subscriptions yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {subscriptions.map((sub) => (
                <li key={sub.id} className="rounded-2xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-navy">{sub.plan_days}-day plan</p>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${SUB_TONE[sub.status] ?? "bg-slate-100 text-slate-600"}`}>{sub.status.charAt(0).toUpperCase() + sub.status.slice(1)}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">{dateLabel(sub.start_date)} → {dateLabel(sub.end_date)}</p>
                  <p className="mt-1 text-xs text-slate-500">Packaging {inr(sub.packaging_fee)} · Delivery {sub.delivery_fee === 0 ? "free" : inr(sub.delivery_fee)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 md:p-6">
          <h2 className="text-xl font-extrabold text-navy">Payment history</h2>
          <p className="mt-1 text-sm text-slate-600">Demo payments are clearly marked. No real money is charged unless Razorpay keys are configured.</p>
          {payments.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No payments yet.</p>
          ) : (
            <div className="table-wrap mt-4">
              <table className="data-table" style={{ minWidth: 560 }}>
                <thead><tr><th>Order</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th><th>Invoice</th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="font-bold text-navy">{payment.order_number}</td>
                      <td>{dateLabel(payment.created_at.slice(0, 10))}</td>
                      <td><span className="capitalize">{payment.method === "demo" ? "Demo payment" : payment.method}</span></td>
                      <td className="font-bold text-navy">{inr(payment.amount)}</td>
                      <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${payment.status === "paid" ? "bg-mint text-green-dark" : payment.status === "failed" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>{payment.status}</span></td>
                      <td>{payment.status === "paid" && payment.order_id ? <Link href={`/print/invoice/${payment.order_id}`} target="_blank" className="link">Download</Link> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
