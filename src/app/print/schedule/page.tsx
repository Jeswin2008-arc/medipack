import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { LogoMark } from "@/components/Logo";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getMedicines, getPatientProfile, getPrescriptions } from "@/lib/data";
import { canViewPatientSchedule } from "@/lib/access";
import { SLOTS, SLOT_LABEL, dateLabel, dateTimeLabel, timeLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Medicine schedule" };
export const dynamic = "force-dynamic";

export default async function PrintSchedulePage({ searchParams }: { searchParams: Promise<{ patient?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  let patientId = params.patient ?? "";
  if (!patientId) {
    if (user.role === "customer") patientId = user.id;
    else if (user.role === "caregiver") redirect("/caregiver");
    else if (user.role === "admin") redirect("/admin/customers");
  }
  const db = await getDb();
  if (!patientId || !(await canViewPatientSchedule(db, user, patientId))) redirect("/dashboard");
  const [profile, medicines, prescriptions] = await Promise.all([getPatientProfile(db, patientId), getMedicines(db, patientId), getPrescriptions(db, patientId)]);
  const active = medicines.filter((m) => m.is_active === 1);
  const rows = SLOTS.flatMap((slot) =>
    active.flatMap((medicine) =>
      (medicine.schedules ?? [])
        .filter((schedule) => schedule.slot === slot)
        .map((schedule) => ({ slot, time: schedule.exact_time, medicine, quantity: schedule.dose_quantity, food: schedule.food_relation })),
    ),
  ).sort((a, b) => (a.slot === b.slot ? a.time.localeCompare(b.time) : SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)));
  const verifiedRx = prescriptions.find((rx) => rx.status === "verified");
  const backHref = user.role === "customer" ? "/customer/medicines" : user.role === "caregiver" ? `/caregiver/patients/${patientId}` : "/admin/orders";
  const exportHref = `/api/export/schedule?patient=${encodeURIComponent(patientId)}`;

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <div className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 md:px-8">
          <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"><ArrowLeft size={16} /> Back</Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <a href={exportHref} className="btn btn-secondary min-h-[46px]"><Download size={17} /> Download CSV</a>
            <PrintButton label="Print / save schedule" />
          </div>
        </div>
      </div>

      <article className="mx-auto mb-10 max-w-5xl bg-white px-6 py-8 shadow-sm md:px-10 md:py-10 print:mb-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex flex-col justify-between gap-6 border-b-2 border-navy pb-6 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3">
            <LogoMark size={50} />
            <div>
              <p className="text-2xl font-extrabold tracking-tight text-navy">Medi<span className="text-brand">Pack</span></p>
              <p className="mt-0.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Medicine schedule</p>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="text-lg font-extrabold text-navy">{profile?.full_name ?? user.full_name}</p>
            <p className="text-sm text-slate-600">{profile?.age ? `Age ${profile.age} · ` : ""}Printed {dateLabel(new Date().toISOString().slice(0, 10))}</p>
            <p className="mt-1 text-xs text-slate-500">For personal use. This is not a new prescription.</p>
          </div>
        </header>

        <section className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
          <div><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Active medicines</p><p className="mt-1 font-extrabold text-navy">{active.length}</p></div>
          <div><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Prescription on file</p><p className="mt-1 font-extrabold text-navy">{prescriptions.length === 0 ? "None" : verifiedRx ? "Verified by pharmacist" : "Pending verification"}</p></div>
          <div><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Schedule generated</p><p className="mt-1 font-extrabold text-navy">{dateTimeLabel(new Date().toISOString())}</p></div>
        </section>

        {rows.length === 0 ? (
          <p className="mt-8 rounded-2xl border-2 border-dashed border-slate-200 px-6 py-12 text-center text-slate-500">No active medicines with a schedule are recorded for this patient.</p>
        ) : (
          <section className="mt-7 space-y-7">
            {SLOTS.map((slot) => {
              const slotRows = rows.filter((row) => row.slot === slot);
              if (slotRows.length === 0) return null;
              return (
                <div key={slot}>
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><span className="h-3 w-3 rounded-full bg-brand" /> {SLOT_LABEL[slot]} medicines</h2>
                  <div className="table-wrap mt-3">
                    <table className="data-table" style={{ minWidth: 720 }}>
                      <thead><tr><th>Time (IST)</th><th>Medicine</th><th>Dose</th><th>Food</th><th>Dates</th><th>Prescribing doctor</th><th>Special instructions</th></tr></thead>
                      <tbody>
                        {slotRows.map((row, index) => (
                          <tr key={`${row.medicine.id}-${slot}-${index}`}>
                            <td className="whitespace-nowrap font-extrabold text-navy">{timeLabel(row.time)}</td>
                            <td><p className="font-extrabold text-navy">{row.medicine.name}</p><p className="text-xs text-slate-500">{row.medicine.strength}</p></td>
                            <td className="whitespace-nowrap font-bold text-navy">{row.quantity} tablet{row.quantity === 1 ? "" : "s"}</td>
                            <td className="whitespace-nowrap">{row.food === "before" ? "Before food" : "After food"}</td>
                            <td className="whitespace-nowrap text-sm">{dateLabel(row.medicine.start_date)}<br />to {dateLabel(row.medicine.end_date)}</td>
                            <td>{row.medicine.doctor_name}</td>
                            <td className="max-w-[230px] text-sm leading-relaxed">{row.medicine.special_instructions || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        <footer className="mt-8 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-500">
          <p><strong className="text-navy">Important:</strong> Follow your doctor&apos;s prescription exactly. Do not start, stop or change a dose without speaking to your doctor. If you miss a dose, do not take an extra dose; follow the prescription or contact a healthcare professional if you are unsure. This schedule is a copy of the details entered by the patient and verified by a pharmacy partner for packing. It does not replace the original prescription.</p>
        </footer>
      </article>
    </div>
  );
}
