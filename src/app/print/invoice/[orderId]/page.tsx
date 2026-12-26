import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { LogoMark } from "@/components/Logo";
import { getCurrentUser } from "@/lib/auth";
import { getDb, getSettings } from "@/lib/db";
import { getOrderById, getPatientProfile, getPharmacyById } from "@/lib/data";
import { canViewOrder } from "@/lib/access";
import { dateLabel, dateTimeLabel, inr, timeLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ orderId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { orderId } = await params;
  const db = await getDb();
  const order = await getOrderById(db, orderId);
  if (!order || !(await canViewOrder(db, user, order, false))) notFound();
  const [payment, profile, pharmacy, settings] = await Promise.all([
    db.prepare("SELECT * FROM payments WHERE order_id = ? AND status = 'paid' ORDER BY paid_at DESC LIMIT 1").bind(order.id).first<{ id: string; method: string; gateway_payment_id: string | null; paid_at: string | null; amount: number }>(),
    getPatientProfile(db, order.patient_user_id),
    order.pharmacy_id ? getPharmacyById(db, order.pharmacy_id) : Promise.resolve(null),
    getSettings(db),
  ]);
  const backHref = user.role === "pharmacy" ? `/pharmacy/orders/${order.id}` : user.role === "customer" ? "/customer/orders" : "/admin/orders";
  const paid = order.payment_status === "paid" && payment;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <div className="no-print mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-5 md:px-8">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"><ArrowLeft size={16} /> Back</Link>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">Tip: choose &ldquo;Save as PDF&rdquo; in the print dialog to download this invoice.</span>
          <PrintButton label="Print / save invoice" />
        </div>
      </div>

      <article className="mx-auto mb-10 max-w-4xl bg-white px-6 py-8 shadow-sm md:px-10 md:py-10 print:mb-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex flex-col justify-between gap-6 border-b-2 border-navy pb-6 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <LogoMark size={52} />
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-navy">Medi<span className="text-brand">Pack</span></p>
              <p className="mt-0.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Medicine plans, packed right</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">Support: {settings.support_phone}<br />{settings.support_email}</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Invoice</p>
            <p className="mt-1 text-xl font-extrabold text-navy">{order.invoice_number}</p>
            <p className="mt-1 text-sm text-slate-600">Order {order.order_number}</p>
            <p className="text-sm text-slate-600">Issued {dateLabel(order.created_at.slice(0, 10))}</p>
            <p className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${paid ? "bg-mint text-green-dark" : "bg-amber-100 text-amber-800"}`}>{paid ? "PAID" : order.payment_status.toUpperCase()}</p>
          </div>
        </header>

        <section className="mt-6 grid gap-6 sm:grid-cols-3">
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500">Billed to</p>
            <p className="mt-1.5 font-extrabold text-navy">{order.patient_name}</p>
            <p className="text-sm text-slate-600">{order.patient_email}</p>
            {profile?.contact_number && <p className="text-sm text-slate-600">{profile.contact_number}</p>}
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{order.delivery_address}<br />{order.delivery_city}, {order.delivery_state} {order.delivery_pincode}</p>
          </div>
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500">Pharmacy partner</p>
            <p className="mt-1.5 font-extrabold text-navy">{pharmacy?.name ?? order.pharmacy_name ?? "MediPack partner pharmacy"}</p>
            {pharmacy?.licence_number && <p className="text-sm text-slate-600">Licence {pharmacy.licence_number}</p>}
            {pharmacy?.address && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{[pharmacy.address, pharmacy.city, pharmacy.state, pharmacy.pincode].filter(Boolean).join(", ")}</p>}
          </div>
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500">Plan</p>
            <p className="mt-1.5 font-extrabold text-navy">{order.plan_days ?? 30}-day medicine plan</p>
            <p className="mt-1 text-sm text-slate-600">{dateLabel(order.plan_start)} → {dateLabel(order.plan_end)}</p>
            <p className="mt-2 text-sm text-slate-600">Estimated delivery: {dateLabel(order.estimated_delivery_date)}</p>
            {order.delivered_at && <p className="text-sm text-slate-600">Delivered: {dateTimeLabel(order.delivered_at)}</p>}
          </div>
        </section>

        <section className="mt-8">
          <div className="table-wrap">
            <table className="data-table" style={{ minWidth: 560 }}>
              <thead><tr><th>Description</th><th>Details</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                <tr>
                  <td className="font-bold text-navy">Medicine estimate</td>
                  <td>Estimated medicine cost for the {order.plan_days ?? 30}-day prescription plan</td>
                  <td className="text-right font-bold text-navy">{inr(order.medicine_charges)}</td>
                </tr>
                <tr>
                  <td className="font-bold text-navy">Medicine packaging charges</td>
                  <td>Individually labelled morning, afternoon and night packets with QR codes ({order.plan_days ?? 30} days)</td>
                  <td className="text-right font-bold text-navy">{inr(order.packaging_charges)}</td>
                </tr>
                <tr>
                  <td className="font-bold text-navy">Home delivery</td>
                  <td>{(order.delivery_charges ?? 0) === 0 ? "Free delivery for this plan" : "Doorstep delivery of the sealed packet box"}</td>
                  <td className="text-right font-bold text-navy">{order.delivery_charges === 0 ? "Free" : inr(order.delivery_charges)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end">
            <dl className="w-full max-w-xs space-y-2 text-sm">
              <div className="flex items-center justify-between gap-6 text-slate-600"><dt>Subtotal</dt><dd>{inr(Number(order.medicine_charges) + Number(order.packaging_charges) + Number(order.delivery_charges))}</dd></div>
              <div className="flex items-center justify-between gap-6 border-t-2 border-navy pt-2.5"><dt className="text-base font-extrabold text-navy">Total amount</dt><dd className="text-xl font-extrabold text-navy">{inr(order.total_amount)}</dd></div>
              <div className="flex items-center justify-between gap-6 text-slate-600"><dt>Amount paid</dt><dd>{paid ? inr(payment?.amount ?? order.total_amount) : inr(0)}</dd></div>
              <div className="flex items-center justify-between gap-6"><dt className="font-bold text-navy">Balance due</dt><dd className="font-extrabold text-navy">{paid ? inr(0) : inr(order.total_amount)}</dd></div>
            </dl>
          </div>
        </section>

        <section className="mt-8 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm sm:grid-cols-2">
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500">Payment</p>
            <p className="mt-1.5 text-navy">Method: <strong>{payment ? (payment.method === "demo" ? "Demo payment (no real money)" : "Razorpay") : "Not paid"}</strong></p>
            {payment?.paid_at && <p className="text-slate-600">Paid on {dateTimeLabel(payment.paid_at)}</p>}
            {payment?.gateway_payment_id && <p className="break-all font-mono text-xs text-slate-500">Reference: {payment.gateway_payment_id}</p>}
            <p className="mt-1 text-slate-600">Payment status: <strong className="capitalize">{order.payment_status}</strong></p>
          </div>
          <div>
            <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-slate-500">Fulfilment</p>
            <p className="mt-1.5 text-navy">Packaging: {order.packaging_status ?? "—"}</p>
            {order.tracking_number && <p className="text-slate-600">Tracking: {order.tracking_number} · {order.delivery_partner_name}</p>}
            {order.delivered_at && <p className="text-slate-600">Delivered on {dateLabel(order.delivered_at.slice(0, 10))} at {timeLabel(new Date(order.delivered_at).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false, hour: "2-digit", minute: "2-digit" }))} IST</p>}
          </div>
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
          <p className="flex items-start gap-2"><BadgeCheck size={15} className="mt-0.5 shrink-0 text-green" /> Prescription verification by a licensed pharmacy professional is mandatory before dispensing. MediPack does not recommend medicines or change treatment. Medicine batch numbers and expiry dates are recorded by the pharmacy partner before packets are dispatched; batch details are available from the pharmacy on request.</p>
          <p className="mt-2">This is a computer-generated invoice for the MediPack demonstration platform. Demo payments charge no money. Questions? Contact {settings.support_email} or {settings.support_phone} ({settings.support_hours}).</p>
        </footer>
      </article>
    </div>
  );
}
