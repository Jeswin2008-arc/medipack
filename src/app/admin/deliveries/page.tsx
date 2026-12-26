import type { Metadata } from "next";
import { CheckCircle2, Clock, PackageCheck, Truck } from "lucide-react";
import { PageHeader, StatCard, StatusBadge, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAllDeliveries } from "@/lib/data";
import { dateLabel, dateTimeLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Deliveries" };
export const dynamic = "force-dynamic";

export default async function AdminDeliveriesPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const deliveries = await getAllDeliveries(db);
  const delivered = deliveries.filter((d) => (d.order_status ?? d.status) === "delivered");
  const out = deliveries.filter((d) => (d.order_status ?? d.status) === "out_for_delivery");
  const ready = deliveries.filter((d) => (d.order_status ?? d.status) === "ready_for_dispatch");
  const pending = deliveries.filter((d) => !["delivered", "out_for_delivery", "ready_for_dispatch"].includes(d.order_status ?? d.status));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Logistics"
        title="Delivery Monitoring"
        subtitle="Monitor delivery partners, tracking numbers, estimated dates and proof of delivery for every paid order. Fields are ready to receive updates from a courier or delivery API."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Delivered" value={delivered.length} icon={<CheckCircle2 size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Out for delivery" value={out.length} hint="With a delivery partner now" icon={<Truck size={22} />} />
        <StatCard label="Ready for dispatch" value={ready.length} hint="Packed and waiting for pickup" icon={<PackageCheck size={22} />} tone="bg-indigo-50 text-indigo-700" />
        <StatCard label="Earlier stages" value={pending.length} hint="Payment, verification or packing" icon={<Clock size={22} />} tone="bg-amber-50 text-amber-700" />
      </div>

      <section className="card overflow-hidden">
        {deliveries.length === 0 ? (
          <div className="p-6"><EmptyState icon={<Truck size={26} />} title="No deliveries yet" text="Delivery records are created when a customer places an order." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 1240 }}>
              <thead>
                <tr><th>Order</th><th>Patient</th><th>City</th><th>Order status</th><th>Delivery partner</th><th>Partner phone</th><th>Tracking</th><th>Estimated</th><th>Delivered</th><th>Proof / note</th></tr>
              </thead>
              <tbody>
                {deliveries.map((delivery) => {
                  const status = delivery.order_status ?? delivery.status;
                  return (
                    <tr key={delivery.id}>
                      <td className="font-extrabold text-navy">{delivery.order_number}</td>
                      <td className="font-semibold text-navy">{delivery.patient_name}</td>
                      <td>{delivery.delivery_city ?? "—"}</td>
                      <td><StatusBadge status={status} /></td>
                      <td>{delivery.delivery_partner_name ?? <span className="text-slate-400">Not assigned</span>}</td>
                      <td>{delivery.delivery_partner_phone ? <a href={`tel:${delivery.delivery_partner_phone.replace(/\s/g, "")}`} className="link">{delivery.delivery_partner_phone}</a> : "—"}</td>
                      <td>{delivery.tracking_number ? <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-navy">{delivery.tracking_number}</span> : "—"}</td>
                      <td>{dateLabel(delivery.estimated_delivery_date)}</td>
                      <td>{delivery.delivered_at ? dateTimeLabel(delivery.delivered_at) : "—"}</td>
                      <td className="max-w-[220px] text-xs leading-relaxed text-slate-600">{delivery.proof_note ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-xs leading-relaxed text-navy-700">
        <strong>Delivery API readiness:</strong> each order has one delivery record with partner name, partner phone, tracking number, status, estimated delivery date, delivered timestamp and proof note. An approved delivery provider integration can update these fields through a server-side webhook, and the customer dashboard will show the new status after the next refresh.
      </div>
    </div>
  );
}
