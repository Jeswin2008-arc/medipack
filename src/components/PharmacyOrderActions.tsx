"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, PackageCheck, ShieldAlert, Truck, XCircle } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/client";
import { dateLabel } from "@/lib/format";

export function PrescriptionReview({ orderId, fileName }: { orderId: string; fileName: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function run(decision: "approve" | "reject") {
    setBusy(decision);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ status: string }>("pharmacy.verifyPrescription", { orderId, decision, reason });
      setMessage(decision === "approve" ? "Prescription verified. You can now enter medicine batch details." : "Prescription marked as needing attention. The patient has been notified and no medicine will be packed.");
      setMode("idle");
      setReason("");
      router.refresh();
      void result;
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-4">
      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">{message}</div>}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">
        <strong>Mandatory check before dispensing.</strong> Confirm that <span className="font-extrabold">{fileName}</span> is a valid prescription, that every medicine, strength and timing matches it, and that the patient details are correct. If anything is unclear, reject it and ask the patient to contact support. Do not guess or change a dose.
      </div>
      {mode === "idle" ? (
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button type="button" className="btn btn-green min-h-[50px]" disabled={busy !== ""} onClick={() => run("approve")}>
            <CheckCircle2 size={19} /> {busy === "approve" ? "Verifying…" : "Verify prescription & approve packing"}
          </button>
          <button type="button" className="btn btn-danger min-h-[50px]" disabled={busy !== ""} onClick={() => setMode("reject")}>
            <XCircle size={18} /> Reject prescription
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <label className="label" htmlFor="reject-reason">Reason for rejection (the patient will see this)</label>
          <textarea id="reject-reason" className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The prescription image is blurred. Please upload a clear photo or contact support." />
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" className="btn btn-danger" disabled={busy !== ""} onClick={() => run("reject")}><ShieldAlert size={17} /> {busy === "reject" ? "Sending…" : "Confirm rejection"}</button>
            <button type="button" className="btn btn-secondary" onClick={() => { setMode("idle"); setError(""); }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function BatchForm({ orderId, medicines, minExpiry }: { orderId: string; medicines: { id: string; name: string; strength: string }[]; minExpiry: string }) {
  const router = useRouter();
  const [medicineId, setMedicineId] = useState(medicines[0]?.id ?? "");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [quantity, setQuantity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ batchNumber: string }>("pharmacy.addBatch", { orderId, medicineId, batchNumber, expiryDate, quantity: Number(quantity) });
      setMessage(`Batch ${result.batchNumber} recorded as verified.`);
      setBatchNumber("");
      setExpiryDate("");
      setQuantity("");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="batch-medicine">Medicine from this patient&apos;s active list</label>
          <select id="batch-medicine" className="input" value={medicineId} onChange={(e) => setMedicineId(e.target.value)} required>
            {medicines.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.strength}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="batch-number">Batch number (from pack)</label>
          <input id="batch-number" className="input uppercase" value={batchNumber} onChange={(e) => setBatchNumber(e.target.value.toUpperCase())} placeholder="e.g. TLM2601" required />
        </div>
        <div>
          <label className="label" htmlFor="batch-expiry">Medicine expiry date</label>
          <input id="batch-expiry" type="date" className="input" value={expiryDate} min={minExpiry} onChange={(e) => setExpiryDate(e.target.value)} required />
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">Must be on or after the plan end date ({dateLabel(minExpiry)}). Batches that expire earlier are refused.</p>
        </div>
        <div>
          <label className="label" htmlFor="batch-qty">Stock quantity in this batch</label>
          <input id="batch-qty" type="number" min={1} step={1} className="input" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="e.g. 120" required />
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn btn-navy min-h-[48px] w-full" disabled={busy || medicines.length === 0}>{busy ? "Saving batch…" : "Save verified batch"}</button>
        </div>
      </div>
    </form>
  );
}

export function FulfilmentForm({
  orderId,
  status,
  initialPartnerName,
  initialPartnerPhone,
  initialTracking,
}: {
  orderId: string;
  status: string;
  initialPartnerName: string;
  initialPartnerPhone: string;
  initialTracking: string;
}) {
  const router = useRouter();
  const [partnerName, setPartnerName] = useState(initialPartnerName);
  const [partnerPhone, setPartnerPhone] = useState(initialPartnerPhone);
  const [tracking, setTracking] = useState(initialTracking);
  const [proofNote, setProofNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (!["packaging_in_progress", "ready_for_dispatch", "out_for_delivery"].includes(status)) return null;

  const nextStatus = status === "packaging_in_progress" ? "ready_for_dispatch" : status === "ready_for_dispatch" ? "out_for_delivery" : "delivered";
  const needsPartner = nextStatus === "out_for_delivery" || nextStatus === "delivered";
  const label = nextStatus === "ready_for_dispatch" ? "Mark ready for dispatch" : nextStatus === "out_for_delivery" ? "Mark out for delivery" : "Confirm delivered";
  const Icon = nextStatus === "delivered" ? CheckCircle2 : nextStatus === "out_for_delivery" ? Truck : PackageCheck;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await apiPost("pharmacy.updateStatus", {
        orderId,
        status: nextStatus,
        deliveryPartnerName: partnerName,
        deliveryPartnerPhone: partnerPhone,
        trackingNumber: tracking,
        proofNote,
      });
      setMessage(nextStatus === "ready_for_dispatch" ? "Order is marked ready for dispatch." : nextStatus === "out_for_delivery" ? "Order is marked out for delivery. The patient can now see the delivery partner and tracking number." : "Delivery confirmed. The patient has been notified.");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">{message}</div>}
      {needsPartner ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="del-partner">Delivery partner name</label>
            <input id="del-partner" className="input" value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="e.g. Ravi Kumar" required />
          </div>
          <div>
            <label className="label" htmlFor="del-phone">Delivery partner phone</label>
            <input id="del-phone" type="tel" className="input" value={partnerPhone} onChange={(e) => setPartnerPhone(e.target.value)} placeholder="+91" required />
          </div>
          <div>
            <label className="label" htmlFor="del-tracking">Tracking number</label>
            <input id="del-tracking" className="input uppercase" value={tracking} onChange={(e) => setTracking(e.target.value.toUpperCase())} placeholder="e.g. MPTRK1021" required />
          </div>
          {nextStatus === "delivered" && (
            <div>
              <label className="label" htmlFor="del-proof">Delivery confirmation note</label>
              <input id="del-proof" className="input" value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder="e.g. Handed to patient at the door." />
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-2xl bg-sky-soft px-4 py-3 text-sm leading-relaxed text-navy-700">Check that every packet is labelled, sealed and counted. Marking it ready tells the patient that dispatch is next.</p>
      )}
      <button type="submit" className={`btn min-h-[50px] ${nextStatus === "delivered" ? "btn-green" : nextStatus === "out_for_delivery" ? "btn-primary" : "btn-navy"}`} disabled={busy}>
        <Icon size={19} /> {busy ? "Updating order…" : label}
      </button>
    </form>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }
  return (
    <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand hover:underline">
      <Copy size={14} /> {copied ? "Copied!" : label}
    </button>
  );
}
