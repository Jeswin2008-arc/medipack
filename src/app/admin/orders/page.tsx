import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, ExternalLink, FileText, PackageCheck, ShieldCheck } from "lucide-react";
import { PageHeader, StatCard, StatusBadge, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAllOrders } from "@/lib/data";
import { dateLabel, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Orders & prescriptions" };
export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const orders = await getAllOrders(db);
  const paid = orders.filter((o) => o.payment_status === "paid");
  const pendingReview = orders.filter((o) => o.status === "prescription_verification_pending");
  const verified = orders.filter((o) => o.prescription_status === "verified");
  const delivered = orders.filter((o) => o.status === "delivered");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Orders & Prescriptions"
        subtitle="Monitor every paid and unpaid order, the assigned pharmacy, prescription verification state, packet count and fulfilment status."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="All orders" value={orders.length} hint={`${paid.length} paid · ${orders.length - paid.length} unpaid`} icon={<ClipboardList size={22} />} />
        <StatCard label="Prescription review pending" value={pendingReview.length} hint="Paid orders waiting for a pharmacist" icon={<FileText size={22} />} tone="bg-amber-50 text-amber-700" />
        <StatCard label="Prescriptions verified" value={verified.length} hint="Verified by an approved pharmacy" icon={<ShieldCheck size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Delivered" value={delivered.length} hint="Completed home deliveries" icon={<PackageCheck size={22} />} tone="bg-indigo-50 text-indigo-700" />
      </div>

      <section className="card overflow-hidden">
        {orders.length === 0 ? (
          <div className="p-6"><EmptyState icon={<ClipboardList size={26} />} title="No orders yet" text="Orders appear here when customers choose a plan." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 1280 }}>
              <thead>
                <tr><th>Order</th><th>Patient</th><th>Pharmacy</th><th>Plan</th><th>Amount</th><th>Payment</th><th>Prescription</th><th>Order status</th><th>Packets</th><th>Created</th><th>Documents</th></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td><p className="font-extrabold text-navy">{order.order_number}</p><p className="mt-0.5 text-xs text-slate-500">{order.invoice_number}</p></td>
                    <td><p className="font-bold text-navy">{order.patient_name}</p><p className="mt-0.5 text-xs text-slate-500">{order.patient_email}</p></td>
                    <td>{order.pharmacy_name ?? <span className="text-amber-800">Unassigned</span>}</td>
                    <td>{order.plan_days ?? "—"} days<p className="mt-0.5 text-xs text-slate-500">{order.plan_start ? `${dateLabel(order.plan_start)} → ${dateLabel(order.plan_end)}` : ""}</p></td>
                    <td className="font-bold text-navy">{inr(order.total_amount)}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${order.payment_status === "paid" ? "bg-mint text-green-dark" : order.payment_status === "refunded" ? "bg-slate-200 text-slate-700" : order.payment_status === "failed" ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>{order.payment_status}</span></td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${order.prescription_status === "verified" ? "bg-mint text-green-dark" : order.prescription_status === "rejected" ? "bg-rose-100 text-rose-800" : order.prescription_status === "pending" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{order.prescription_status === "verified" ? "Verified" : order.prescription_status === "rejected" ? "Needs attention" : order.prescription_status === "pending" ? "Pending review" : "None"}</span></td>
                    <td><StatusBadge status={order.status} /></td>
                    <td className="font-bold text-navy">{order.packet_count ?? 0}</td>
                    <td>{dateLabel(order.created_at.slice(0, 10))}</td>
                    <td>
                      <div className="flex flex-col gap-1.5">
                        {order.payment_status === "paid" && <Link href={`/print/invoice/${order.id}`} target="_blank" className="link inline-flex items-center gap-1 text-xs"><FileText size={13} /> Invoice</Link>}
                        {order.prescription_file_key && <a href={`/api/file?key=${encodeURIComponent(order.prescription_file_key)}`} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs"><ExternalLink size={13} /> Prescription</a>}
                        {(order.packet_count ?? 0) > 0 && <Link href={`/print/labels/${order.id}`} target="_blank" className="link inline-flex items-center gap-1 text-xs"><PackageCheck size={13} /> Labels</Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-500">Prescription files are only visible to the patient, their linked caregivers, the assigned pharmacy and authorized administrators. Opening a prescription from here is for support, complaint handling or audit purposes only.</p>
    </div>
  );
}
