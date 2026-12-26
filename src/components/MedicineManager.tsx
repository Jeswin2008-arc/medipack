"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Download, ExternalLink, FileText, Pause, Pencil, Pill, Play, Plus, Printer, ShieldCheck, Stethoscope, Upload, X } from "lucide-react";
import { ActionButton } from "./ActionButton";
import { apiPost, errorMessage, uploadFile } from "@/lib/client";
import { SLOTS, SLOT_DEFAULT_TIME, SLOT_ICON, SLOT_LABEL, dateLabel, prescriptionLabel, timeLabel, type Slot } from "@/lib/format";
import type { MedicineRow, PrescriptionRow } from "@/lib/types";

interface SlotState {
  enabled: boolean;
  time: string;
}

const RX_TONES: Record<string, string> = {
  verified: "bg-mint text-green-dark",
  pending: "bg-amber-100 text-amber-800",
  rejected: "bg-rose-100 text-rose-800",
};

function emptySlots(): Record<Slot, SlotState> {
  return {
    morning: { enabled: true, time: SLOT_DEFAULT_TIME.morning },
    afternoon: { enabled: false, time: SLOT_DEFAULT_TIME.afternoon },
    night: { enabled: false, time: SLOT_DEFAULT_TIME.night },
  };
}

export function MedicineManager({ medicines, prescriptions, today }: { medicines: MedicineRow[]; prescriptions: PrescriptionRow[]; today: string }) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicineRow | null>(null);
  const [rxOpen, setRxOpen] = useState(false);

  const [name, setName] = useState("");
  const [strength, setStrength] = useState("");
  const [doseQuantity, setDoseQuantity] = useState("1");
  const [slots, setSlots] = useState<Record<Slot, SlotState>>(emptySlots);
  const [foodRelation, setFoodRelation] = useState<"before" | "after">("after");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [prescriptionId, setPrescriptionId] = useState("");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [rxFile, setRxFile] = useState<File | null>(null);
  const [rxNotes, setRxNotes] = useState("");
  const [rxBusy, setRxBusy] = useState(false);
  const [rxError, setRxError] = useState("");
  const [rxMessage, setRxMessage] = useState("");

  const activeCount = useMemo(() => medicines.filter((m) => m.is_active === 1).length, [medicines]);

  function openAdd() {
    setEditing(null);
    setName("");
    setStrength("");
    setDoseQuantity("1");
    setSlots(emptySlots());
    setFoodRelation("after");
    setStartDate(today);
    setEndDate("");
    setDoctorName("");
    setPrescriptionId(prescriptions[0]?.id ?? "");
    setSpecialInstructions("");
    setFile(null);
    setError("");
    setMessage("");
    setFormOpen(true);
  }

  function openEdit(medicine: MedicineRow) {
    setEditing(medicine);
    setName(medicine.name);
    setStrength(medicine.strength);
    setDoseQuantity(String(medicine.dose_quantity));
    const nextSlots = emptySlots();
    for (const slot of SLOTS) {
      const found = medicine.schedules?.find((s) => s.slot === slot);
      nextSlots[slot] = found ? { enabled: true, time: found.exact_time } : { enabled: false, time: SLOT_DEFAULT_TIME[slot] };
    }
    if (!nextSlots.morning.enabled && !nextSlots.afternoon.enabled && !nextSlots.night.enabled) nextSlots.morning.enabled = true;
    setSlots(nextSlots);
    setFoodRelation(medicine.food_relation);
    setStartDate(medicine.start_date);
    setEndDate(medicine.end_date);
    setDoctorName(medicine.doctor_name);
    setPrescriptionId(medicine.prescription_id ?? prescriptions[0]?.id ?? "");
    setSpecialInstructions(medicine.special_instructions ?? "");
    setFile(null);
    setError("");
    setMessage("");
    setFormOpen(true);
  }

  function toggleSlot(slot: Slot) {
    setSlots((prev) => ({ ...prev, [slot]: { ...prev[slot], enabled: !prev[slot].enabled } }));
  }

  async function submitMedicine(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const enabledSlots = SLOTS.filter((slot) => slots[slot].enabled);
    if (enabledSlots.length === 0) {
      setError("Choose at least one time: morning, afternoon or night.");
      return;
    }
    if (!endDate) {
      setError("Enter an end date for this medicine.");
      return;
    }
    setBusy(true);
    try {
      let rxId = prescriptionId;
      if (file) {
        const uploaded = await uploadFile("prescription", file);
        const rx = await apiPost<{ prescriptionId: string }>("prescription.create", { fileKey: uploaded.fileKey, fileName: uploaded.fileName, fileType: uploaded.fileType, notes: `Uploaded with ${name || "medicine"}.` });
        rxId = rx.prescriptionId;
      }
      const slotPayload: Record<string, string> = {};
      for (const slot of enabledSlots) slotPayload[slot] = slots[slot].time;
      const payload = {
        id: editing?.id,
        name,
        strength,
        doseQuantity: Number(doseQuantity),
        slots: slotPayload,
        foodRelation,
        startDate,
        endDate,
        doctorName,
        specialInstructions,
        prescriptionId: rxId,
      };
      const result = await apiPost<{ message: string }>(editing ? "medicine.update" : "medicine.create", payload);
      setMessage(result.message);
      setFormOpen(false);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitPrescription(event: React.FormEvent) {
    event.preventDefault();
    setRxError("");
    setRxMessage("");
    if (!rxFile) {
      setRxError("Choose a JPG, PNG, WebP or PDF file first.");
      return;
    }
    setRxBusy(true);
    try {
      const uploaded = await uploadFile("prescription", rxFile);
      const rx = await apiPost<{ prescriptionId: string; message: string }>("prescription.create", { fileKey: uploaded.fileKey, fileName: uploaded.fileName, fileType: uploaded.fileType, notes: rxNotes });
      setRxMessage(rx.message);
      setRxFile(null);
      setRxNotes("");
      setRxOpen(false);
      router.refresh();
    } catch (err) {
      setRxError(errorMessage(err));
    } finally {
      setRxBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-sky-mid bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="text-sm leading-relaxed text-slate-600">
          <strong className="text-navy">{activeCount} active medicine{activeCount === 1 ? "" : "s"}</strong> · {prescriptions.length} prescription{prescriptions.length === 1 ? "" : "s"} on file. You can add as many medicines as your prescription lists.
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={openAdd}><Plus size={18} /> Add medicine</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setRxError(""); setRxMessage(""); setRxOpen(true); }}><Upload size={17} /> Upload prescription</button>
          <a href="/api/export/schedule" className="btn btn-secondary"><Download size={17} /> Schedule CSV</a>
          <Link href="/print/schedule" target="_blank" className="btn btn-secondary"><Printer size={17} /> Print schedule</Link>
        </div>
      </div>

      {message && <div className="rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}

      {medicines.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-soft text-brand"><Pill size={30} /></span>
          <h3 className="mt-4 text-xl font-extrabold text-navy">No medicines yet</h3>
          <p className="mt-2 max-w-md text-[0.98rem] leading-relaxed text-slate-600">Add each medicine exactly as your doctor wrote it. Include the strength, tablets per dose, timing and food instructions.</p>
          <button type="button" className="btn btn-primary mt-5" onClick={openAdd}><Plus size={18} /> Add your first medicine</button>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {medicines.map((medicine) => {
            const active = medicine.is_active === 1;
            const medSlots = medicine.schedules && medicine.schedules.length > 0 ? medicine.schedules : SLOTS.filter((slot) => medicine[slot] === 1).map((slot) => ({ id: `${medicine.id}-${slot}`, slot, exact_time: medicine.exact_time, dose_quantity: medicine.dose_quantity }));
            return (
              <article key={medicine.id} className={`card p-5 md:p-6 ${active ? "" : "bg-slate-50/70"}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${active ? "bg-sky-soft text-brand" : "bg-slate-200 text-slate-500"}`}><Pill size={23} /></span>
                    <div className="min-w-0">
                      <h3 className="text-lg font-extrabold leading-tight text-navy">{medicine.name}</h3>
                      <p className="mt-0.5 text-sm font-bold text-slate-500">{medicine.strength} · {medicine.dose_quantity} tablet{medicine.dose_quantity === 1 ? "" : "s"} per dose</p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${active ? "bg-mint text-green-dark" : "bg-slate-200 text-slate-600"}`}>{active ? "Active" : "Paused"}</span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {medSlots.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1.5 rounded-xl border border-sky-mid bg-sky-soft/60 px-3 py-2 text-sm font-bold text-navy-700">
                      <span aria-hidden="true">{SLOT_ICON[s.slot]}</span> {SLOT_LABEL[s.slot]} · {timeLabel(s.exact_time)} · {s.dose_quantity} tab{s.dose_quantity === 1 ? "" : "s"}
                    </span>
                  ))}
                  <span className="inline-flex items-center rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">{medicine.food_relation === "before" ? "Before food" : "After food"}</span>
                </div>

                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <CalendarDays size={17} className="mt-0.5 shrink-0 text-slate-400" />
                    <div><dt className="text-xs font-bold uppercase tracking-wider text-slate-400">Dates</dt><dd className="font-semibold text-navy-700">{dateLabel(medicine.start_date)} → {dateLabel(medicine.end_date)}</dd></div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Stethoscope size={17} className="mt-0.5 shrink-0 text-slate-400" />
                    <div><dt className="text-xs font-bold uppercase tracking-wider text-slate-400">Prescribing doctor</dt><dd className="font-semibold text-navy-700">{medicine.doctor_name}</dd></div>
                  </div>
                </dl>

                {medicine.special_instructions && <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm leading-relaxed text-amber-900"><strong>Special instructions:</strong> {medicine.special_instructions}</p>}

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center gap-2 text-sm">
                    {medicine.prescription_id ? (
                      <>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${RX_TONES[medicine.prescription_status ?? "pending"]}`}>{prescriptionLabel(medicine.prescription_status ?? "pending")}</span>
                        <a href={`/api/file?key=${encodeURIComponent(medicine.prescription_file_key ?? "")}`} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs"><FileText size={14} /> Prescription <ExternalLink size={12} /></a>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-slate-500">No prescription linked</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(medicine)}><Pencil size={15} /> Edit</button>
                    <ActionButton
                      action="medicine.toggle"
                      payload={{ id: medicine.id, isActive: !active }}
                      className={`btn btn-sm ${active ? "btn-secondary" : "btn-green"}`}
                      busyText="Saving…"
                    >
                      {active ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Resume</>}
                    </ActionButton>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="card p-5 md:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-navy">Your prescriptions</h2>
            <p className="mt-0.5 text-sm text-slate-600">Prescription files are private. Only you, your linked caregiver, your assigned pharmacy and authorized administrators can view them.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm self-start" onClick={() => setRxOpen(true)}><Upload size={15} /> Add prescription</button>
        </div>
        {prescriptions.length === 0 ? (
          <p className="mt-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No prescription uploaded yet. Upload a clear photo or PDF before you place a plan order.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {prescriptions.map((rx) => (
              <li key={rx.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-soft text-brand"><FileText size={19} /></span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-navy">{rx.file_name}</p>
                    <p className="text-xs text-slate-500">Uploaded {dateLabel(rx.created_at.slice(0, 10))}{rx.notes ? ` · ${rx.notes}` : ""}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${RX_TONES[rx.status]}`}>{prescriptionLabel(rx.status)}</span>
                  <a href={`/api/file?key=${encodeURIComponent(rx.file_key)}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm"><ExternalLink size={14} /> View</a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-sm leading-relaxed text-navy-700">
        <ShieldCheck size={19} className="mt-0.5 shrink-0 text-green" />
        <span>Changing a medicine here does not change your doctor&apos;s prescription. Packets already prepared by the pharmacy keep their original contents. Changes apply when the pharmacy prepares new packets. Never change a dose without speaking to your doctor.</span>
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-navy/55 p-3 backdrop-blur-sm md:p-6" role="dialog" aria-modal="true" aria-labelledby="medicine-form-title">
          <div className="mx-auto my-2 w-full max-w-2xl rounded-3xl bg-white shadow-2xl md:my-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div>
                <h2 id="medicine-form-title" className="text-xl font-extrabold text-navy">{editing ? "Edit medicine" : "Add medicine"}</h2>
                <p className="mt-1 text-sm text-slate-600">Copy the details exactly from your doctor&apos;s prescription. MediPack does not suggest doses.</p>
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200" aria-label="Close form"><X size={20} /></button>
            </div>
            <form onSubmit={submitMedicine} className="space-y-5 px-6 py-6">
              {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="med-name">Medicine name</label>
                  <input id="med-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Metformin" required />
                </div>
                <div>
                  <label className="label" htmlFor="med-strength">Strength</label>
                  <input id="med-strength" className="input" value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="e.g. 500 mg" required />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="med-qty">Tablets per dose</label>
                  <input id="med-qty" type="number" min={1} max={20} step={1} className="input" value={doseQuantity} onChange={(e) => setDoseQuantity(e.target.value)} required />
                </div>
                <div>
                  <label className="label" htmlFor="med-food">Before or after food?</label>
                  <select id="med-food" className="input" value={foodRelation} onChange={(e) => setFoodRelation(e.target.value as "before" | "after")}>
                    <option value="after">After food</option>
                    <option value="before">Before food</option>
                  </select>
                </div>
              </div>

              <div>
                <p className="label">When should this medicine be taken?</p>
                <div className="space-y-2.5">
                  {SLOTS.map((slot) => (
                    <div key={slot} className={`flex flex-col gap-3 rounded-2xl border-2 p-3.5 sm:flex-row sm:items-center sm:justify-between ${slots[slot].enabled ? "border-brand/40 bg-sky-soft/50" : "border-slate-200 bg-white"}`}>
                      <label className="flex cursor-pointer items-center gap-3 text-[0.98rem] font-bold text-navy">
                        <input type="checkbox" className="h-5 w-5 accent-[#1f7ae0]" checked={slots[slot].enabled} onChange={() => toggleSlot(slot)} />
                        <span aria-hidden="true" className="text-lg">{SLOT_ICON[slot]}</span> {SLOT_LABEL[slot]} packet
                      </label>
                      {slots[slot].enabled && (
                        <div className="flex items-center gap-2 pl-8 sm:pl-0">
                          <label className="text-xs font-bold text-slate-500" htmlFor={`time-${slot}`}>Exact time (IST)</label>
                          <input id={`time-${slot}`} type="time" className="input w-auto py-2" value={slots[slot].time} onChange={(e) => setSlots((prev) => ({ ...prev, [slot]: { ...prev[slot], time: e.target.value } }))} required />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="med-start">Start date</label>
                  <input id="med-start" type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                </div>
                <div>
                  <label className="label" htmlFor="med-end">End date</label>
                  <input id="med-end" type="date" className="input" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
                  <p className="mt-1.5 text-xs text-slate-500">For a 30, 60 or 90-day plan, keep this date on or after the plan end date.</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="med-doctor">Prescribing doctor</label>
                  <input id="med-doctor" className="input" value={doctorName} onChange={(e) => setDoctorName(e.target.value)} placeholder="e.g. Dr. Meera Iyer" required />
                </div>
                <div>
                  <label className="label" htmlFor="med-rx">Link to a prescription</label>
                  <select id="med-rx" className="input" value={prescriptionId} onChange={(e) => setPrescriptionId(e.target.value)}>
                    <option value="">No prescription selected</option>
                    {prescriptions.map((rx) => (
                      <option key={rx.id} value={rx.id}>{rx.file_name} · {prescriptionLabel(rx.status)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="med-file">Upload prescription {editing ? "(optional replacement)" : "(photo or PDF)"}</label>
                <input id="med-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-sky-soft file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-navy-700" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">JPG, PNG, WebP or PDF up to 5 MB. Uploading a new file links the medicine to the new prescription. {editing && "Leave empty to keep the current prescription."}</p>
                {file && <p className="mt-1.5 text-xs font-semibold text-brand">Selected: {file.name}</p>}
              </div>

              <div>
                <label className="label" htmlFor="med-notes">Special instructions (optional)</label>
                <textarea id="med-notes" className="input min-h-[88px]" value={specialInstructions} onChange={(e) => setSpecialInstructions(e.target.value)} placeholder="e.g. Take with a full glass of water. Do not crush." />
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary min-h-[48px]" disabled={busy}>{busy ? "Saving medicine…" : editing ? "Save changes" : "Add medicine"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rxOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="rx-form-title">
          <div className="my-8 w-full max-w-lg rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div>
                <h2 id="rx-form-title" className="text-xl font-extrabold text-navy">Upload prescription</h2>
                <p className="mt-1 text-sm text-slate-600">A clear photo or PDF helps the pharmacist verify it quickly.</p>
              </div>
              <button type="button" onClick={() => setRxOpen(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200" aria-label="Close upload form"><X size={20} /></button>
            </div>
            <form onSubmit={submitPrescription} className="space-y-4 px-6 py-6">
              {rxError && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{rxError}</div>}
              <div>
                <label className="label" htmlFor="rx-file">Prescription file</label>
                <input id="rx-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-sky-soft file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-navy-700" onChange={(e) => setRxFile(e.target.files?.[0] ?? null)} required />
                <p className="mt-1.5 text-xs text-slate-500">JPG, PNG, WebP or PDF up to 5 MB. The file is stored privately.</p>
              </div>
              <div>
                <label className="label" htmlFor="rx-notes">Notes for the pharmacist (optional)</label>
                <textarea id="rx-notes" className="input min-h-[80px]" value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} placeholder="e.g. This prescription replaces the earlier upload." />
              </div>
              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <button type="button" className="btn btn-secondary" onClick={() => setRxOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={rxBusy}>{rxBusy ? "Uploading…" : "Upload prescription"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
