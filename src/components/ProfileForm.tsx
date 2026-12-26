"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Eye, Save, UserRound } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/client";

export interface ProfileFormValues {
  fullName: string;
  email: string;
  phone: string;
  age: string;
  contactNumber: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  largeText: boolean;
  highContrast: boolean;
}

export function ProfileForm({ initial, caregiverCode }: { initial: ProfileFormValues; caregiverCode?: string }) {
  const router = useRouter();
  const [values, setValues] = useState<ProfileFormValues>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const text = localStorage.getItem("mp_text");
      const contrast = localStorage.getItem("mp_contrast") === "true";
      return { ...initial, largeText: text === "large" || text === "xlarge", highContrast: contrast };
    } catch {
      return initial;
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  function set<K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function copyCode() {
    if (!caregiverCode) return;
    try {
      await navigator.clipboard.writeText(caregiverCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Select the code and copy it.");
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ message: string }>("profile.update", {
        ...values,
        accessibilityPrefs: { largeText: values.largeText, highContrast: values.highContrast },
      });
      if (values.largeText) document.documentElement.dataset.text = "large";
      else delete document.documentElement.dataset.text;
      if (values.highContrast) document.documentElement.dataset.contrast = "true";
      else delete document.documentElement.dataset.contrast;
      try {
        localStorage.setItem("mp_text", values.largeText ? "large" : "standard");
        localStorage.setItem("mp_contrast", String(values.highContrast));
      } catch {}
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
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-soft text-brand"><UserRound size={22} /></span>
        <div>
          <h2 className="text-xl font-extrabold text-navy">Patient profile</h2>
          <p className="text-sm text-slate-600">Keep these details current for prescriptions, delivery and emergencies.</p>
        </div>
      </div>

      {error && <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
      {message && <div className="mt-5 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}

      {caregiverCode && (
        <div className="mt-5 rounded-2xl border border-sky-mid bg-sky-soft/70 p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Your caregiver code</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <code className="rounded-xl border-2 border-dashed border-brand/40 bg-white px-4 py-2.5 text-xl font-extrabold tracking-[0.12em] text-navy">{caregiverCode}</code>
            <button type="button" onClick={copyCode} className="btn btn-secondary btn-sm self-start"><Copy size={15} /> {copied ? "Copied!" : "Copy code"}</button>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">Share this code only with a family member or caregiver you trust. They enter it from their caregiver account to link to you. You can remove their access at any time below.</p>
        </div>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="pf-name">Full name</label>
          <input id="pf-name" className="input" value={values.fullName} onChange={(e) => set("fullName", e.target.value)} autoComplete="name" required />
        </div>
        <div>
          <label className="label" htmlFor="pf-email">Email address</label>
          <input id="pf-email" className="input" value={values.email} disabled />
          <p className="mt-1.5 text-xs text-slate-500">Email is used for login and cannot be changed here.</p>
        </div>
        <div>
          <label className="label" htmlFor="pf-phone">Contact number</label>
          <input id="pf-phone" type="tel" className="input" value={values.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />
        </div>
        <div>
          <label className="label" htmlFor="pf-age">Age</label>
          <input id="pf-age" type="number" min={1} max={120} className="input" value={values.age} onChange={(e) => set("age", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="pf-address">Delivery address</label>
          <input id="pf-address" className="input" value={values.addressLine} onChange={(e) => set("addressLine", e.target.value)} placeholder="Flat, building, street, area" autoComplete="street-address" />
        </div>
        <div>
          <label className="label" htmlFor="pf-city">City</label>
          <input id="pf-city" className="input" value={values.city} onChange={(e) => set("city", e.target.value)} autoComplete="address-level2" />
        </div>
        <div>
          <label className="label" htmlFor="pf-state">State</label>
          <input id="pf-state" className="input" value={values.state} onChange={(e) => set("state", e.target.value)} autoComplete="address-level1" />
        </div>
        <div>
          <label className="label" htmlFor="pf-pin">PIN code</label>
          <input id="pf-pin" className="input" inputMode="numeric" maxLength={6} value={values.pincode} onChange={(e) => set("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" />
        </div>
        <div>
          <label className="label" htmlFor="pf-emg-name">Emergency contact name</label>
          <input id="pf-emg-name" className="input" value={values.emergencyContactName} onChange={(e) => set("emergencyContactName", e.target.value)} placeholder="Family member or friend" />
        </div>
        <div>
          <label className="label" htmlFor="pf-emg-phone">Emergency contact number</label>
          <input id="pf-emg-phone" type="tel" className="input" value={values.emergencyContactPhone} onChange={(e) => set("emergencyContactPhone", e.target.value)} placeholder="+91" />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="flex items-center gap-2 font-extrabold text-navy"><Eye size={18} className="text-brand" /> Accessibility preferences</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">These preferences are saved with your profile and apply on this device.</p>
        <div className="mt-3 space-y-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold text-navy">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#1f7ae0]" checked={values.largeText} onChange={(e) => set("largeText", e.target.checked)} />
            <span>Use larger text across MediPack<br /><span className="font-normal text-slate-500">Makes buttons, labels and instructions easier to read.</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold text-navy">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#1f7ae0]" checked={values.highContrast} onChange={(e) => set("highContrast", e.target.checked)} />
            <span>Use high contrast colours<br /><span className="font-normal text-slate-500">Adds stronger contrast and underlines links.</span></span>
          </label>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button type="submit" className="btn btn-primary min-h-[50px] px-7" disabled={busy}><Save size={18} /> {busy ? "Saving profile…" : "Save profile"}</button>
      </div>
      {copied && <span className="sr-only" role="status"><Check size={14} /> Caregiver code copied.</span>}
    </form>
  );
}
