import Link from "next/link";
import { CheckCircle2, Clock, MapPin, PackageCheck, Phone, Truck } from "lucide-react";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getDeliveriesForPatient, getOrdersForPatient } from "@/lib/data";
import { ORDER_STATUS_LABEL, dateLabel, dateTimeLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

const FLOW = ["order_received", "prescription_verification_pending", "prescription_verified", "packaging_in_progress", "ready_for_dispatch", "out_for_delivery", "delivered"];

export default async function CustomerDeliveriesPage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  const [deliveries, orders] = await Promise.all([getDeliveriesForPatient(db, user.id), getOrdersForPatient(db, user.id)]);
  const addressByOrder = new Map(orders.map((o) => [o.id, `${o.delivery_address}, ${o.delivery_city ?? ""} ${o.delivery_pincode ?? ""}`]));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Home delivery"
        title="Deliveries"
        subtitle="Track every medicine order from prescription verification to your doorstep. Delivery partner details, tracking number and estimated delivery date are shown as soon as the pharmacy dispatches your order."
        actions={<Link href="/customer/orders" className="btn btn-secondary min-h-[46px]">View plans &amp; orders</Link>}
      />

      {deliveries.length === 0 ? (
        <div className="card p-6">
          <EmptyState icon={<Truck size={26} />} title="No deliveries yet" text="When you place a medicine plan order, delivery tracking will appear here with partner details, estimated date and confirmation." action={<Link href="/customer/orders/new" className="btn btn-primary">Choose a plan</Link>} />
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {deliveries.map((delivery) => {
            const status = delivery.order_status ?? delivery.status;
            const stepIndex = Math.max(0, FLOW.indexOf(status));
            const progress = Math.round(((stepIndex + 1) / FLOW.length) * 100);
            const delivered = status === "delivered";
            return (
              <article key={delivery.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.13em] text-slate-500">Order</p>
                    <h2 className="mt-0.5 text-xl font-extrabold text-navy">{delivery.order_number ?? "Medicine order"}</h2>
                    <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600"><MapPin size={15} className="mt-0.5 shrink-0" /> {addressByOrder.get(delivery.order_id) ?? delivery.delivery_city ?? "Delivery address on file"}</p>
                  </div>
                  <StatusBadge status={status} />
                </div>
                <div className="space-y-5 p-5 md:p-6">
                  <div>
                    <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-slate-500"><span>Progress</span><span>{Math.min(stepIndex + 1, FLOW.length)} of {FLOW.length}</span></div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${delivered ? "bg-green" : "bg-brand"}`} style={{ width: `${progress}%` }} /></div>
                    <p className="mt-2 text-sm font-bold text-navy">{ORDER_STATUS_LABEL[status] ?? status.replaceAll("_", " ")}</p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><Phone size={14} /> Delivery partner</p>
                      {delivery.delivery_partner_name ? (
                        <>
                          <p className="mt-1.5 font-extrabold text-navy">{delivery.delivery_partner_name}</p>
                          <a href={`tel:${(delivery.delivery_partner_phone ?? "").replace(/\s/g, "")}`} className="link text-sm">{delivery.delivery_partner_phone}</a>
                        </>
                      ) : (
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">Assigned when the pharmacy marks your order out for delivery.</p>
                      )}
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><Clock size={14} /> {delivered ? "Delivered" : "Estimated delivery"}</p>
                      <p className="mt-1.5 font-extrabold text-navy">{delivered && delivery.delivered_at ? dateTimeLabel(delivery.delivered_at) : dateLabel(delivery.estimated_delivery_date)}</p>
                      {delivery.tracking_number ? <p className="mt-1 text-xs font-semibold text-slate-500">Tracking {delivery.tracking_number}</p> : <p className="mt-1 text-xs text-slate-500">Tracking number appears on dispatch.</p>}
                    </div>
                  </div>

                  {delivered ? (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-mint-strong bg-mint px-4 py-3.5 text-sm leading-relaxed text-green-dark">
                      <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
                      <span><strong>Delivery confirmed.</strong> {delivery.proof_note ?? "Marked delivered by the pharmacy partner."} Follow your prescription and confirm each dose in Daily Packets.</span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-sm leading-relaxed text-navy-700">
                      <PackageCheck size={19} className="mt-0.5 shrink-0" />
                      <span>Your order is being handled by the pharmacy. You will receive a notification when it is dispatched and delivered. The estimated date can change if the pharmacy needs to contact you about the prescription.</span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-500">
        Delivery updates come from the pharmacy partner dashboard. The platform stores delivery partner name, phone, tracking number, estimated delivery date and proof of delivery so a delivery API or courier webhook can update the same records in a future integration.
      </div>
    </div>
  );
}
