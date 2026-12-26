"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, FileText, Printer, RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";
import { StatusBadge } from "./ui";
import { errorMessage, payForOrder } from "@/lib/client";
import { ORDER_STATUS_LABEL, dateLabel, inr, planLabel, timeLabel } from "@/lib/format";
import type { OrderRow } from "@/lib/types";

const FLOW = ["order_received", "prescription_verification_pending", "prescription_verified", "packaging_in_progress", "ready_for_dispatch", "out_for_delivery", "delivered"];

export function OrdersPanel({ orders, justPaid }: { orders: OrderRow[]; justPaid?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [openId, setOpenId] = useState<string | null>(justPaid ?? null);

  async function pay(orderId: string) {
    setBusy(`pay-${orderId}`);
    setError("");
    setMessage("");
    try {
      await payForOrder(orderId);
      setMessage("Payment received. Your prescription is now with the pharmacy for verification.");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  async function renew(orderId: string) {
    setBusy(`renew-${orderId}`);
    setError("");
    setMessage("");
    try {
      const created = await apiCreateOrder(orderId);
      await payForOrder(created.orderId);
      setMessage(`Your new ${planLabel(created.planDays)} order ${created.orderNumber} is paid and sent to the pharmacy for prescription verification.`);
      setOpenId(created.orderId);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      router.refresh();
    } finally {
      setBusy("");
    }
  }

  async function apiCreateOrder(orderId: string): Promise<{ orderId: string; orderNumber: string; planDays: number }> {
    const { apiPost } = await import("@/lib/client");
    return apiPost<{ orderId: string; orderNumber: string; total: number; planDays: number }>("order.reorder", { orderId });
  }

  return (
    <div className="space-y-4">
      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">{message}</div>}
      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}

      {orders.length === 0 && (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-soft text-brand"><FileText size={30} /></span>
          <h2 className="mt-4 text-xl font-extrabold text-navy">No orders yet</h2>
          <p className="mt-2 max-w-md text-[0.98rem] leading-relaxed text-slate-600">Choose a 30, 60 or 90-day plan. After payment, a verified pharmacy reviews your prescription and prepares your daily packets.</p>
          <Link href="/customer/orders/new" className="btn btn-primary mt-5">Choose a plan</Link>
        </div>
      )}

      {orders.map((order) => {
        const paid = order.payment_status === "paid";
        const flowIndex = Math.max(0, FLOW.indexOf(order.status));
        const rejected = order.prescription_status === "rejected";
        const busyHere = busy.endsWith(order.id);
        const isOpen = openId === order.id;
        return (
          <article key={order.id} className="card overflow-hidden">
            <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6">
              <div className="flex items-start gap-4">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${paid ? "bg-sky-soft text-brand" : "bg-amber-100 text-amber-800"}`}><FileText size={23} /></span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold text-navy">{order.order_number}</h3>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{order.plan_days ?? 30}-day plan · Placed {dateLabel(order.created_at.slice(0, 10))} · {order.pharmacy_name ?? "Pharmacy assignment pending"}</p>
                  <p className="mt-0.5 text-xs text-slate-500">Invoice {order.invoice_number ?? "—"} · {order.packet_count ?? 0} daily packets generated</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center md:flex-col md:items-end">
                <p className="text-2xl font-extrabold text-navy">{inr(order.total_amount)}</p>
                <span className={`self-start rounded-full px-3 py-1 text-xs font-extrabold md:self-auto ${order.payment_status === "paid" ? "bg-mint text-green-dark" : order.payment_status === "refunded" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-800"}`}>{order.payment_status === "paid" ? "Paid" : order.payment_status === "pending" ? "Payment pending" : order.payment_status}</span>
              </div>
            </div>

            {rejected && order.status === "prescription_verification_pending" && (
              <div className="mx-5 mb-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm leading-relaxed text-rose-900 md:mx-6">
                <ShieldAlert size={19} className="mt-0.5 shrink-0" />
                <span><strong>Prescription needs attention.</strong> The pharmacy could not verify it. No medicine will be packed. Contact support and speak to your doctor if a new prescription is needed.</span>
              </div>
            )}

            <div className="border-t border-slate-100 px-5 py-5 md:px-6">
              <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <span>Order progress</span>
                    <span>{flowIndex + 1} of {FLOW.length}</span>
                  </div>
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${order.status === "delivered" ? "bg-green" : "bg-brand"}`} style={{ width: `${((flowIndex + 1) / FLOW.length) * 100}%` }} />
                  </div>
                  <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                    {FLOW.map((step, idx) => (
                      <li key={step} className={`flex items-start gap-2 text-sm ${idx <= flowIndex ? "font-bold text-navy" : "text-slate-400"}`}>
                        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.66rem] font-extrabold ${idx < flowIndex ? "bg-mint text-green-dark" : idx === flowIndex ? "bg-brand text-white" : "bg-slate-100 text-slate-400"}`}>{idx < flowIndex ? "✓" : idx + 1}</span>
                        {ORDER_STATUS_LABEL[step]}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Plan period</p>
                    <p className="mt-0.5 font-semibold text-navy">{dateLabel(order.plan_start)} → {dateLabel(order.plan_end)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Delivery address</p>
                    <p className="mt-0.5 font-semibold leading-relaxed text-navy">{order.delivery_address}, {order.delivery_city} {order.delivery_pincode}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Est. delivery</p>
                      <p className="mt-0.5 font-semibold text-navy">{dateLabel(order.estimated_delivery_date)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Packaging &amp; delivery</p>
                      <p className="mt-0.5 font-semibold text-navy">{inr(order.packaging_charges)} + {inr(order.delivery_charges)}</p>
                    </div>
                  </div>
                  {order.tracking_number && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Delivery partner</p>
                      <p className="mt-0.5 font-semibold text-navy">{order.delivery_partner_name} · {order.delivery_partner_phone}</p>
                      <p className="text-xs font-semibold text-slate-500">Tracking {order.tracking_number}</p>
                    </div>
                  )}
                  {order.delivered_at && <p className="text-xs font-bold text-green-dark">Delivered {dateLabel(order.delivered_at.slice(0, 10))} at {timeLabel(new Date(order.delivered_at).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false, hour: "2-digit", minute: "2-digit" }))} IST</p>}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                {!paid && order.status === "order_received" && (
                  <button type="button" className="btn btn-primary min-h-[46px]" disabled={busyHere} onClick={() => pay(order.id)}>
                    <CreditCard size={18} /> {busyHere ? "Opening payment…" : "Pay now"}
                  </button>
                )}
                {paid && order.status !== "order_received" && (
                  <button type="button" className="btn btn-primary min-h-[46px]" disabled={busyHere} onClick={() => renew(order.id)}>
                    {order.status === "delivered" ? <RotateCcw size={17} /> : <RefreshCw size={17} />} {busyHere ? "Creating new order…" : "Renew / reorder this plan"}
                  </button>
                )}
                {(order.packet_count ?? 0) > 0 && (
                  <>
                    <Link href={`/customer/packets`} className="btn btn-secondary min-h-[46px]">View daily packets</Link>
                    <Link href={`/print/labels/${order.id}`} target="_blank" className="btn btn-secondary min-h-[46px]"><Printer size={17} /> Packet labels</Link>
                  </>
                )}
                {paid && (
                  <Link href={`/print/invoice/${order.id}`} target="_blank" className="btn btn-secondary min-h-[46px]"><FileText size={17} /> Invoice</Link>
                )}
                <button type="button" className="btn btn-ghost min-h-[46px] px-3 text-sm font-bold text-brand hover:bg-sky-soft" onClick={() => setOpenId(isOpen ? null : order.id)}>{isOpen ? "Hide details" : "View details"}</button>
              </div>

              {isOpen && (
                <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Prescription</p>
                    <p className="mt-1 font-semibold text-navy">{order.prescription_file_name ?? "Not attached"} · {order.prescription_status === "verified" ? "Verified by pharmacist" : order.prescription_status === "rejected" ? "Needs attention" : "Pending review"}</p>
                    {order.prescription_file_key && <a href={`/api/file?key=${encodeURIComponent(order.prescription_file_key)}`} target="_blank" rel="noreferrer" className="link mt-1 inline-block text-xs">View uploaded prescription</a>}
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Order summary</p>
                    <p className="mt-1 text-navy">Medicine estimate {inr(order.medicine_charges)}</p>
                    <p className="text-navy">Packaging {inr(order.packaging_charges)} · Delivery {inr(order.delivery_charges)}</p>
                    <p className="mt-0.5 font-extrabold text-navy">Total {inr(order.total_amount)}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Packaging note</p>
                    <p className="mt-1 text-navy">{order.packaging_status ?? "—"}</p>
                  </div>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
