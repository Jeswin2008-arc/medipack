"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, CheckCircle2, CreditCard, FileText, MapPin, ShieldCheck } from "lucide-react";
import { apiPost, errorMessage, payForOrder } from "@/lib/client";
import { addDays, calculatePricing, cn, dateLabel, inr, type PricingInput } from "@/lib/format";

interface CheckoutProps {
  tabletsPerDay: number;
  pricing: PricingInput;
  startDate: string;
  coverageStart: string;
  coverageEnd: string;
  profile: { addressLine: string; city: string; state: string; pincode: string };
  prescriptions: { id: string; fileName: string; status: string; createdAt: string }[];
  gatewayLive: boolean;
}

export function CheckoutClient({ tabletsPerDay, pricing, startDate, coverageStart, coverageEnd, profile, prescriptions, gatewayLive }: CheckoutProps) {
  const router = useRouter();
  const [planDays, setPlanDays] = useState(30);
  const [addressLine, setAddressLine] = useState(profile.addressLine);
  const [city, setCity] = useState(profile.city);
  const [state, setState] = useState(profile.state);
  const [pincode, setPincode] = useState(profile.pincode);
  const [prescriptionId, setPrescriptionId] = useState(prescriptions.find((rx) => rx.status === "verified")?.id ?? prescriptions[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ orderId: string; orderNumber: string; total: number; mode: string } | null>(null);

  const planEnd = addDays(startDate, planDays - 1);
  const breakdown = useMemo(() => calculatePricing(planDays, tabletsPerDay, pricing), [planDays, tabletsPerDay, pricing]);
  const datesOk = coverageStart <= startDate && coverageEnd >= planEnd;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    let created: { orderId: string; orderNumber: string; total: number } | null = null;
    try {
      created = await apiPost<{ orderId: string; orderNumber: string; total: number }>("order.create", {
        planDays,
        addressLine,
        city,
        state,
        pincode,
        prescriptionId,
      });
      const payment = await payForOrder(created.orderId);
      setDone({ ...created, mode: payment.mode });
      router.refresh();
    } catch (err) {
      const detail = errorMessage(err);
      setError(created ? `Your order ${created.orderNumber} was saved, but payment is not complete. ${detail} You can pay from Plans & Orders.` : detail);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card mx-auto max-w-2xl p-7 text-center md:p-10">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-mint text-green-dark"><CheckCircle2 size={40} /></span>
        <h2 className="mt-5 text-2xl font-extrabold text-navy md:text-3xl">Order confirmed</h2>
        <p className="mt-3 text-[1.02rem] leading-relaxed text-slate-600">Order <strong className="text-navy">{done.orderNumber}</strong> is paid ({done.mode === "demo" ? "demo payment" : "Razorpay"}) and sent to a verified pharmacy partner. They will review your prescription before any medicine is packed.</p>
        <div className="mt-6 grid gap-3 rounded-2xl bg-slate-50 p-5 text-left text-sm sm:grid-cols-2">
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Amount</p><p className="mt-1 text-lg font-extrabold text-navy">{inr(done.total)}</p></div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Plan starts</p><p className="mt-1 text-lg font-extrabold text-navy">{dateLabel(startDate)}</p></div>
        </div>
        <div className="mt-6 rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-left text-sm leading-relaxed text-navy-700">
          <strong>What happens next?</strong> The pharmacy verifies your prescription, records the medicine batch numbers and expiry dates, generates individually labelled packets with QR codes, and dispatches them to your address. You can follow every step in Plans &amp; Orders.
        </div>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/customer/orders" className="btn btn-primary min-h-[50px] px-7">View my order <ArrowRight size={18} /></Link>
          <Link href="/customer" className="btn btn-secondary min-h-[50px] px-7">Go to overview</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
      <div className="space-y-6">
        <section className="card p-5 md:p-6">
          <h2 className="text-xl font-extrabold text-navy">1. Choose your plan length</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">Packets are prepared for every day of the plan, starting {dateLabel(startDate)}. You can renew or reorder later.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[30, 60, 90].map((days) => {
              const price = calculatePricing(days, tabletsPerDay, pricing);
              const selected = planDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPlanDays(days)}
                  aria-pressed={selected}
                  className={cn("relative rounded-2xl border-2 p-4 text-left transition", selected ? "border-brand bg-sky-soft shadow-sm" : "border-slate-200 bg-white hover:border-slate-300")}
                >
                  {days === 90 && <span className="absolute right-3 top-3 rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-extrabold uppercase tracking-wider text-white">Best value</span>}
                  <span className="block text-2xl font-extrabold text-navy">{days} days</span>
                  <span className="mt-1 block text-xs font-semibold text-slate-500">{price.tabletCount} tablets · {days} daily sets</span>
                  <span className="mt-3 block text-lg font-extrabold text-navy">{inr(price.total)}</span>
                  <span className="mt-0.5 block text-[0.7rem] leading-snug text-slate-500">Packaging {inr(price.packagingCharges)} · Delivery {price.deliveryCharges === 0 ? "free" : inr(price.deliveryCharges)}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
            <span className="inline-flex items-center gap-1.5 font-semibold text-navy"><CalendarDays size={16} className="text-brand" /> Plan period: {dateLabel(startDate)} → {dateLabel(planEnd)}</span>
            <span className="text-slate-600">{tabletsPerDay} tablet{tabletsPerDay === 1 ? "" : "s"} per day from your active medicines</span>
          </div>
          {!datesOk && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">
              <strong>Your medicine dates do not cover this plan yet.</strong> Active medicines are scheduled from {dateLabel(coverageStart)} to {dateLabel(coverageEnd)}. This plan needs cover from {dateLabel(startDate)} to {dateLabel(planEnd)}. Go to <Link href="/customer/medicines" className="font-extrabold underline">My Medicines</Link>, update the end date or pause medicines that no longer apply, then return here.
            </div>
          )}
        </section>

        <section className="card p-5 md:p-6">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><FileText size={21} className="text-brand" /> 2. Select your prescription</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">The pharmacy can prepare packets only after a pharmacist verifies the prescription linked to this order.</p>
          <div className="mt-4 space-y-2.5">
            {prescriptions.map((rx) => (
              <label key={rx.id} className={cn("flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3.5", prescriptionId === rx.id ? "border-brand bg-sky-soft/60" : "border-slate-200 hover:border-slate-300")}>
                <input type="radio" name="prescription" className="h-5 w-5 accent-[#1f7ae0]" checked={prescriptionId === rx.id} onChange={() => setPrescriptionId(rx.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-navy">{rx.fileName}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Uploaded {dateLabel(rx.createdAt.slice(0, 10))} · {rx.status === "verified" ? "Already verified by a pharmacist" : rx.status === "rejected" ? "Needs attention — contact support first" : "Pending verification"}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">Need to use a different prescription? <Link href="/customer/medicines" className="link">Upload it from My Medicines</Link>.</p>
        </section>

        <section className="card p-5 md:p-6">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><MapPin size={21} className="text-brand" /> 3. Delivery address</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">We use this address for home delivery. Saved from your profile; you can change it here or in your profile.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="co-address">Address line</label>
              <input id="co-address" className="input" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} placeholder="Flat, building, street, area" required />
            </div>
            <div>
              <label className="label" htmlFor="co-city">City</label>
              <input id="co-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required />
            </div>
            <div>
              <label className="label" htmlFor="co-state">State</label>
              <input id="co-state" className="input" value={state} onChange={(e) => setState(e.target.value)} placeholder="State" required />
            </div>
            <div>
              <label className="label" htmlFor="co-pincode">PIN code</label>
              <input id="co-pincode" className="input" inputMode="numeric" pattern="\d{6}" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit PIN" required />
              <p className="mt-1.5 text-xs text-slate-500">We currently deliver in Mumbai and Thane, Maharashtra.</p>
            </div>
          </div>
        </section>
      </div>

      <aside className="xl:sticky xl:top-24 xl:self-start">
        <div className="card overflow-hidden">
          <div className="bg-navy px-5 py-5 text-white md:px-6">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-sky-mid">Order summary</p>
            <h2 className="mt-1 text-xl font-extrabold">{planDays}-day medicine plan</h2>
            <p className="mt-1 text-sm text-sky-soft/80">{dateLabel(startDate)} → {dateLabel(planEnd)}</p>
          </div>
          <div className="space-y-3 p-5 text-sm md:p-6">
            {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
            <div className="flex items-center justify-between gap-3"><span className="text-slate-600">Medicine estimate</span><span className="font-extrabold text-navy">{inr(breakdown.medicineCharges)}</span></div>
            <p className="-mt-2 text-xs text-slate-500">{breakdown.tabletCount} tablets × {inr(pricing.tabletRate)} per tablet</p>
            <div className="flex items-center justify-between gap-3"><span className="text-slate-600">Medicine packaging charges</span><span className="font-extrabold text-navy">{inr(breakdown.packagingCharges)}</span></div>
            <div className="flex items-center justify-between gap-3"><span className="text-slate-600">Delivery charges</span><span className={cn("font-extrabold", breakdown.deliveryCharges === 0 ? "text-green-dark" : "text-navy")}>{breakdown.deliveryCharges === 0 ? "Free" : inr(breakdown.deliveryCharges)}</span></div>
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-200 pt-3.5">
              <span className="text-base font-extrabold text-navy">Total amount</span>
              <span className="text-2xl font-extrabold text-navy">{inr(breakdown.total)}</span>
            </div>
            <div className={cn("rounded-2xl border px-3.5 py-3 text-xs leading-relaxed", gatewayLive ? "border-sky-mid bg-sky-soft text-navy-700" : "border-amber-200 bg-amber-50 text-amber-900")}>
              {gatewayLive ? (
                <><strong>Secure Razorpay checkout.</strong> You will pay on Razorpay&apos;s secure page after you continue. MediPack does not store your card or UPI details.</>
              ) : (
                <><strong>Demo payment mode.</strong> No payment gateway keys are configured and no real money is charged. Your order is marked paid so you can test the full workflow. Razorpay is ready to switch on with project keys.</>
              )}
            </div>
            <button type="submit" className="btn btn-primary min-h-[54px] w-full text-[1.03rem]" disabled={busy || !datesOk || !prescriptionId}>
              {busy ? "Creating order and starting payment…" : <><CreditCard size={19} /> Pay {inr(breakdown.total)} &amp; place order</>}
            </button>
            <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-green" /> By placing this order you confirm the medicine details match your doctor&apos;s prescription. Only a pharmacy professional can verify and prepare packets.</p>
          </div>
        </div>
      </aside>
    </form>
  );
}
