import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ClipboardList } from "lucide-react";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getOrdersForPharmacy, getPharmacyByUserId } from "@/lib/data";
import { dateLabel, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Customer orders" };
export const dynamic = "force-dynamic";

const TABS: { id: string; label: string; statuses: string[] | null }[] = [
  { id: "all", label: "All", statuses: null },
  { id: "review", label: "Prescription review", statuses: ["prescription_verification_pending"] },
  { id: "packing", label: "Packing", statuses: ["prescription_verified", "packaging_in_progress"] },
  { id: "dispatch", label: "Dispatch & delivery", statuses: ["ready_for_dispatch", "out_for_delivery"] },
  { id: "delivered", label: "Delivered", statuses: ["delivered"] },
];

export default async function PharmacyOrdersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await requireUser(["pharmacy"]);
  const db = await getDb();
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") redirect("/pharmacy");
  const params = await searchParams;
  const activeTab = TABS.find((tab) => tab.id === params.view) ?? TABS[0];
  const allOrders = await getOrdersForPharmacy(db, pharmacy.id);
  const orders = activeTab.statuses ? allOrders.filter((o) => activeTab.statuses?.includes(o.status)) : allOrders;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pharmacy order queue"
        title="Customer Orders"
        subtitle="Every paid order assigned to your pharmacy. Open an order to verify the prescription, add batches, generate packets and update delivery."
        actions={<Link href="/pharmacy" className="btn btn-secondary min-h-[46px]">Back to overview</Link>}
      />

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const count = tab.statuses ? allOrders.filter((o) => tab.statuses?.includes(o.status)).length : allOrders.length;
          const active = tab.id === activeTab.id;
          return (
            <Link key={tab.id} href={tab.id === "all" ? "/pharmacy/orders" : `/pharmacy/orders?view=${tab.id}`} className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold ${active ? "border-brand bg-sky-soft text-navy" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}>
              {tab.label} <span className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${active ? "bg-brand text-white" : "bg-slate-100 text-slate-600"}`}>{count}</span>
            </Link>
          );
        })}
      </div>

      <section className="card overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-6"><EmptyState icon={<ClipboardList size={26} />} title="No orders in this view" text="Try another status filter. New paid orders appear automatically after a customer completes payment." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 980 }}>
              <thead>
                <tr><th>Order</th><th>Patient</th><th>Plan</th><th>Amount</th><th>Prescription</th><th>Order status</th><th>Packets</th><th></th></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td><p className="font-extrabold text-navy">{order.order_number}</p><p className="mt-0.5 text-xs text-slate-500">{dateLabel(order.created_at.slice(0, 10))}</p></td>
                    <td><p className="font-bold text-navy">{order.patient_name}</p><p className="mt-0.5 text-xs text-slate-500">{order.patient_email}</p></td>
                    <td>{order.plan_days ?? 30} days<p className="mt-0.5 text-xs text-slate-500">{dateLabel(order.plan_start)} → {dateLabel(order.plan_end)}</p></td>
                    <td className="font-bold text-navy">{inr(order.total_amount)}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${order.prescription_status === "verified" ? "bg-mint text-green-dark" : order.prescription_status === "rejected" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>{order.prescription_status === "verified" ? "Verified" : order.prescription_status === "rejected" ? "Needs attention" : "Pending review"}</span></td>
                    <td><StatusBadge status={order.status} /></td>
                    <td>{order.packet_count ?? 0}</td>
                    <td><Link href={`/pharmacy/orders/${order.id}`} className="btn btn-primary btn-sm min-h-[42px]">Open <ArrowRight size={15} /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="rounded-2xl border border-mint-strong bg-mint/70 px-4 py-3.5 text-sm leading-relaxed text-green-dark">
        <strong>Safety reminder:</strong> Prescription verification is mandatory before dispensing. Do not enter batches or generate packets for an unverified prescription. Do not add medicines that are not on the prescription.
      </div>
    </div>
  );
}
