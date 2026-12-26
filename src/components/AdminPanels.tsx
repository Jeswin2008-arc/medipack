"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Play, Save, ShieldAlert, XCircle } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/client";
import { dateTimeLabel } from "@/lib/format";
import type { ComplaintRow, Settings } from "@/lib/types";

export function PharmacyAdminActions({ pharmacyId, pharmacyName, status, hasLicence }: { pharmacyId: string; pharmacyName: string; status: string; hasLicence: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function decide(next: "approved" | "rejected") {
    setBusy(next);
    setError("");
    setMessage("");
    try {
      if (next === "rejected" && reason.trim().length < 4) {
        setError("Give a short reason for rejecting or revoking approval.");
        setBusy("");
        return;
      }
      const result = await apiPost<{ message: string }>("admin.setPharmacyStatus", { pharmacyId, status: next, reason });
      setMessage(result.message);
      setMode("idle");
      setReason("");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="rounded-xl border border-mint-strong bg-mint px-3.5 py-2.5 text-xs font-semibold text-green-dark" role="status">{message}</div>}

      {mode === "reject" ? (
        <div className="space-y-2.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5">
          <label className="label" htmlFor={`reject-${pharmacyId}`}>{status === "approved" ? "Reason for revoking approval" : "Reason for rejection"} (shown to the pharmacy)</label>
          <textarea id={`reject-${pharmacyId}`} className="input min-h-[78px] text-sm" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Licence document is not readable. Upload a clear copy." />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-danger btn-sm" disabled={busy !== ""} onClick={() => decide("rejected")}><ShieldAlert size={15} /> {busy === "rejected" ? "Saving…" : status === "approved" ? "Confirm revoke" : "Confirm rejection"}</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMode("idle"); setError(""); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-2">
          {status !== "approved" && (
            <button type="button" className="btn btn-green btn-sm" disabled={busy !== "" || !hasLicence} title={!hasLicence ? "No licence document uploaded" : undefined} onClick={() => decide("approved")}>
              <CheckCircle2 size={16} /> {busy === "approved" ? "Approving…" : "Approve pharmacy"}
            </button>
          )}
          {status !== "approved" && hasLicence && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setMode("reject")}><XCircle size={15} /> Reject</button>
          )}
          {status === "approved" && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setMode("reject")}><Ban size={15} /> Revoke approval</button>
          )}
          {status !== "approved" && !hasLicence && <span className="self-center text-xs font-semibold text-amber-800">Approve is blocked until the pharmacy uploads a licence document.</span>}
        </div>
      )}
      <p className="text-[0.7rem] leading-relaxed text-slate-400">Action applies to {pharmacyName}.</p>
    </div>
  );
}

export function CustomerToggle({ userId, name, isActive }: { userId: string; name: string; isActive: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (isActive && !window.confirm(`Disable ${name}'s account? They will be signed out and cannot log in until you enable the account again.`)) return;
    setBusy(true);
    setError("");
    try {
      await apiPost("admin.toggleUser", { userId, isActive: !isActive });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" className={`btn btn-sm ${isActive ? "btn-danger" : "btn-green"}`} disabled={busy} onClick={run}>
        {isActive ? <><Ban size={14} /> Disable</> : <><Play size={14} /> Enable</>}
      </button>
      {error && <span className="max-w-[180px] text-xs font-semibold text-rose-700">{error}</span>}
    </span>
  );
}

const COMPLAINT_TONE: Record<string, string> = {
  open: "border-amber-200 bg-amber-50/60",
  in_review: "border-sky-mid bg-sky-soft/40",
  resolved: "border-mint-strong bg-mint/30",
};

export function ComplaintAdminCard({ complaint }: { complaint: ComplaintRow }) {
  const router = useRouter();
  const [status, setStatus] = useState(complaint.status);
  const [response, setResponse] = useState(complaint.admin_response ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const submitter = complaint.user_name ?? complaint.guest_name ?? "Guest user";
  const email = complaint.user_email ?? complaint.guest_email ?? "No email";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ message: string }>("admin.updateComplaint", { id: complaint.id, status, response });
      setMessage(result.message);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`rounded-2xl border-2 p-4 md:p-5 ${COMPLAINT_TONE[complaint.status] ?? "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-navy">{complaint.subject}</h3>
          <p className="mt-0.5 text-sm text-slate-600">{submitter} · {email}{complaint.user_role ? ` · ${complaint.user_role}` : complaint.user_id ? "" : " · public contact form"}{complaint.order_number ? ` · Order ${complaint.order_number}` : ""}</p>
          <p className="mt-0.5 text-xs text-slate-500">Received {dateTimeLabel(complaint.created_at)}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${complaint.status === "open" ? "bg-amber-100 text-amber-800" : complaint.status === "in_review" ? "bg-sky-100 text-sky-800" : "bg-mint text-green-dark"}`}>{complaint.status === "in_review" ? "In review" : complaint.status}</span>
      </div>
      <p className="mt-3 whitespace-pre-line rounded-xl bg-white/80 px-4 py-3 text-sm leading-relaxed text-slate-700">{complaint.message}</p>

      {error && <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
      {message && <div className="mt-3 rounded-xl border border-mint-strong bg-mint px-3.5 py-2.5 text-sm font-semibold text-green-dark" role="status">{message}</div>}

      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
        <div>
          <label className="label" htmlFor={`status-${complaint.id}`}>Status</label>
          <select id={`status-${complaint.id}`} className="input" value={status} onChange={(e) => setStatus(e.target.value as "open" | "in_review" | "resolved")}>
            <option value="open">Open</option>
            <option value="in_review">In review</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`response-${complaint.id}`}>Reply to the customer (shown in their account and sent as a notification)</label>
          <textarea id={`response-${complaint.id}`} className="input min-h-[84px]" value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Write a clear reply or resolution." />
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <button type="submit" className="btn btn-primary btn-sm min-h-[42px]" disabled={busy}><Save size={15} /> {busy ? "Saving…" : "Save complaint update"}</button>
      </div>
    </form>
  );
}

const SETTING_FIELDS: { key: string; label: string; hint: string; type: "text" | "email" | "number"; prefix?: string }[] = [
  { key: "support_phone", label: "Support phone number", hint: "Shown on the homepage and in customer support.", type: "text" },
  { key: "support_email", label: "Support email address", hint: "Shown on the homepage and in customer support.", type: "email" },
  { key: "support_hours", label: "Support hours", hint: "Shown next to the support phone number.", type: "text" },
  { key: "tablet_rate", label: "Medicine estimate rate per tablet", hint: "Used only for the estimate shown before payment. Rupees per tablet.", type: "number", prefix: "₹" },
  { key: "packaging_fee_per_30_days", label: "Packaging charge per 30 days", hint: "30-day plan = 1×, 60-day = 2×, 90-day = 3×.", type: "number", prefix: "₹" },
  { key: "delivery_fee", label: "Delivery charge for shorter plans", hint: "Applied when the plan is shorter than the free-delivery threshold.", type: "number", prefix: "₹" },
  { key: "free_delivery_from_days", label: "Free delivery from this many days", hint: "Set 60 so 60 and 90-day plans get free delivery.", type: "number" },
  { key: "refill_reminder_days", label: "Refill reminder window (days)", hint: "Send a refill reminder when this many days or fewer remain.", type: "number" },
];

export function SettingsForm({ settings, gatewayLive }: { settings: Settings; gatewayLive: boolean }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, settings[f.key] ?? ""])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const changed = SETTING_FIELDS.filter((field) => values[field.key] !== (settings[field.key] ?? ""));
      if (changed.length === 0) {
        setMessage("No changes to save.");
        return;
      }
      for (const field of changed) {
        await apiPost("admin.updateSetting", { key: field.key, value: values[field.key] });
      }
      setMessage(`${changed.length} setting${changed.length === 1 ? "" : "s"} saved. New orders use the updated charges immediately.`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-navy">Platform settings</h2>
          <p className="mt-1 text-sm text-slate-600">These values control support contact details, order charges and reminders across MediPack.</p>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${gatewayLive ? "bg-mint text-green-dark" : "bg-amber-100 text-amber-800"}`}>{gatewayLive ? "Razorpay keys configured" : "Demo payment mode"}</span>
      </div>
      {error && <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="mt-4 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">{message}</div>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {SETTING_FIELDS.map((field) => (
          <div key={field.key}>
            <label className="label" htmlFor={`setting-${field.key}`}>{field.label}</label>
            <div className="relative">
              {field.prefix && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-500">{field.prefix}</span>}
              <input
                id={`setting-${field.key}`}
                type={field.type}
                min={field.type === "number" ? 0 : undefined}
                step={field.key === "tablet_rate" ? "0.5" : field.type === "number" ? 1 : undefined}
                className={`input ${field.prefix ? "pl-9" : ""}`}
                value={values[field.key]}
                onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                required
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{field.hint}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-2xl border border-sky-mid bg-sky-soft/70 px-4 py-3 text-xs leading-relaxed text-navy-700">
        Payment gateway: {gatewayLive ? "Razorpay live keys are present. Checkout creates a Razorpay order and verifies the payment signature on the server." : "No Razorpay keys are set, so checkout uses a clearly labelled demo payment that charges no money. To enable Razorpay, add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET as project secrets."}
      </div>
      <div className="mt-5 flex justify-end">
        <button type="submit" className="btn btn-primary min-h-[50px] px-7" disabled={busy}><Save size={18} /> {busy ? "Saving settings…" : "Save settings"}</button>
      </div>
    </form>
  );
}
