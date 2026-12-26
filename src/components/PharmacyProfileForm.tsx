"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Save, Upload } from "lucide-react";
import { apiPost, errorMessage, uploadFile } from "@/lib/client";

export interface PharmacyProfileValues {
  ownerName: string;
  email: string;
  pharmacyName: string;
  licenceNumber: string;
  contactPhone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  licenceDocumentKey: string;
  licenceFileName: string;
}

export function PharmacyProfileForm({ initial }: { initial: PharmacyProfileValues }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function set<K extends keyof PharmacyProfileValues>(key: K, value: PharmacyProfileValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let licenceDocumentKey = "";
      let licenceFileName = "";
      if (file) {
        const uploaded = await uploadFile("licence", file);
        licenceDocumentKey = uploaded.fileKey;
        licenceFileName = uploaded.fileName;
      }
      const result = await apiPost<{ message: string }>("pharmacy.updateProfile", {
        ownerName: values.ownerName,
        name: values.pharmacyName,
        licenceNumber: values.licenceNumber,
        contactPhone: values.contactPhone,
        address: values.address,
        city: values.city,
        state: values.state,
        pincode: values.pincode,
        licenceDocumentKey,
        licenceFileName,
      });
      setMessage(result.message);
      setFile(null);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card p-5 md:p-7">
      <h2 className="text-xl font-extrabold text-navy">Pharmacy &amp; licence details</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">These details are shown to administrators during approval and to customers whose orders you handle.</p>
      {error && <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold leading-relaxed text-rose-800" role="alert">{error}</div>}
      {message && <div className="mt-5 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold leading-relaxed text-green-dark" role="status">{message}</div>}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="pp-pharmacy">Pharmacy name</label>
          <input id="pp-pharmacy" className="input" value={values.pharmacyName} onChange={(e) => set("pharmacyName", e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="pp-owner">Owner / licensed pharmacist</label>
          <input id="pp-owner" className="input" value={values.ownerName} onChange={(e) => set("ownerName", e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="pp-licence">Licence number</label>
          <input id="pp-licence" className="input uppercase" value={values.licenceNumber} onChange={(e) => set("licenceNumber", e.target.value.toUpperCase())} required />
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">If you change the licence number or upload a new licence, the pharmacy returns to pending approval.</p>
        </div>
        <div>
          <label className="label" htmlFor="pp-phone">Contact phone</label>
          <input id="pp-phone" type="tel" className="input" value={values.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pp-email">Contact email</label>
          <input id="pp-email" className="input" value={values.email} disabled />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="pp-address">Pharmacy address</label>
          <input id="pp-address" className="input" value={values.address} onChange={(e) => set("address", e.target.value)} placeholder="Shop number, building, street, area" />
        </div>
        <div>
          <label className="label" htmlFor="pp-city">City</label>
          <input id="pp-city" className="input" value={values.city} onChange={(e) => set("city", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pp-state">State</label>
          <input id="pp-state" className="input" value={values.state} onChange={(e) => set("state", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pp-pin">PIN code</label>
          <input id="pp-pin" className="input" inputMode="numeric" maxLength={6} value={values.pincode} onChange={(e) => set("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="flex items-center gap-2 font-extrabold text-navy"><FileText size={18} className="text-brand" /> Pharmacy licence document</h3>
        {values.licenceDocumentKey ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-navy">{values.licenceFileName || "Uploaded licence document"}</p>
              <p className="text-xs text-slate-500">Private document · visible to you and administrators only</p>
            </div>
            <a href={`/api/file?key=${encodeURIComponent(values.licenceDocumentKey)}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">View licence</a>
          </div>
        ) : (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900">No licence document uploaded yet. An administrator cannot approve your pharmacy until you upload it.</p>
        )}
        <div className="mt-3">
          <label className="label" htmlFor="pp-file">{values.licenceDocumentKey ? "Upload a replacement licence (optional)" : "Upload licence (photo or PDF)"}</label>
          <input id="pp-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-sky-soft file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-navy-700" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">JPG, PNG, WebP or PDF up to 5 MB. Uploading a new document sends your pharmacy for re-approval.</p>
          {file && <p className="mt-1.5 text-xs font-semibold text-brand">Selected: {file.name}</p>}
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button type="submit" className="btn btn-primary min-h-[50px] px-7" disabled={busy}><Save size={18} /> {busy ? "Saving pharmacy details…" : "Save pharmacy details"}</button>
      </div>
      <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><Upload size={14} className="mt-0.5 shrink-0" /> Only upload genuine licence information. Providing false details is not allowed and can lead to removal from the partner network.</p>
    </form>
  );
}
