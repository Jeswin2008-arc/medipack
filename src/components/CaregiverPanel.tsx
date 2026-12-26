"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Save, UserPlus } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/client";

export function CaregiverLinkForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ message: string }>("caregiver.link", { code });
      setMessage(result.message);
      setCode("");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}
      <div>
        <label className="label" htmlFor="cg-code">Patient caregiver code</label>
        <div className="relative">
          <Link2 size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="cg-code" className="input pl-10 uppercase tracking-[0.08em]" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. MAX-CARE-2026" autoComplete="off" required />
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">The patient finds this code in Profile &amp; Caregiver. The code is not a password.</p>
      </div>
      <button type="submit" className="btn btn-primary min-h-[48px] w-full" disabled={busy}><UserPlus size={18} /> {busy ? "Linking patient…" : "Link patient"}</button>
    </form>
  );
}

export function CaregiverProfileForm({ initial }: { initial: { fullName: string; email: string; phone: string } }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ message: string }>("profile.update", { fullName, phone });
      setMessage(result.message);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5 md:p-7">
      <h2 className="text-xl font-extrabold text-navy">Caregiver profile</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">Your name is shown to the patient when you link to their account.</p>
      {error && <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
      {message && <div className="mt-5 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="cgp-name">Full name</label>
          <input id="cgp-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required />
        </div>
        <div>
          <label className="label" htmlFor="cgp-email">Email address</label>
          <input id="cgp-email" className="input" value={initial.email} disabled />
          <p className="mt-1.5 text-xs text-slate-500">Used for login and cannot be changed here.</p>
        </div>
        <div>
          <label className="label" htmlFor="cgp-phone">Contact number</label>
          <input id="cgp-phone" type="tel" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
        </div>
      </div>
      <div className="mt-6 flex justify-end">
        <button type="submit" className="btn btn-primary min-h-[48px] px-7" disabled={busy}><Save size={18} /> {busy ? "Saving…" : "Save profile"}</button>
      </div>
    </form>
  );
}
