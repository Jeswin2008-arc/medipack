import Link from "next/link";
import { AlertTriangle, FileText, Pill } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CheckoutClient } from "@/components/CheckoutClient";
import { requireUser } from "@/lib/auth";
import { getDb, getEnv, getSettings } from "@/lib/db";
import { getMedicines, getPatientProfile, getPrescriptions } from "@/lib/data";
import { razorpayConfigured } from "@/lib/razorpay";
import { addDays, pricingFromSettings, todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  const [profile, medicines, prescriptions, settings, env] = await Promise.all([
    getPatientProfile(db, user.id),
    getMedicines(db, user.id),
    getPrescriptions(db, user.id),
    getSettings(db),
    getEnv(),
  ]);

  const active = medicines.filter((m) => m.is_active === 1);
  const schedules = active.flatMap((m) => m.schedules ?? []);
  const tabletsPerDay = schedules.reduce((sum, s) => sum + Number(s.dose_quantity), 0);
  const coverageStart = schedules.length > 0 ? schedules.map((s) => s.start_date).sort().at(-1) ?? "" : "";
  const coverageEnd = schedules.length > 0 ? schedules.map((s) => s.end_date).sort()[0] ?? "" : "";
  const startDate = addDays(todayIST(), 2);

  const blockers: { icon: React.ReactNode; title: string; text: string; href: string; cta: string }[] = [];
  if (active.length === 0) {
    blockers.push({ icon: <Pill size={26} />, title: "Add at least one active medicine", text: "Your plan is built from the medicines and timings you enter. Add each medicine exactly as your doctor prescribed it, with start and end dates that cover your plan.", href: "/customer/medicines", cta: "Go to My Medicines" });
  }
  if (prescriptions.length === 0) {
    blockers.push({ icon: <FileText size={26} />, title: "Upload your prescription", text: "A licensed pharmacy can prepare packets only after it verifies your prescription. Upload a clear photo or PDF from My Medicines.", href: "/customer/medicines", cta: "Upload prescription" });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Subscription & checkout"
        title="Choose your medicine plan"
        subtitle="Pick 30, 60 or 90 days. Review the exact charges before you pay. After payment, a verified pharmacy reviews your prescription, records batch expiry dates and prepares labelled packets for every day."
      />

      {blockers.length > 0 ? (
        <div className="space-y-4">
          {blockers.map((b) => (
            <div key={b.title} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
              <div className="flex items-start gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">{b.icon}</span>
                <div>
                  <h2 className="text-lg font-extrabold text-navy">{b.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{b.text}</p>
                </div>
              </div>
              <Link href={b.href} className="btn btn-primary min-h-[48px] shrink-0">{b.cta}</Link>
            </div>
          ))}
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">
            <AlertTriangle size={19} className="mt-0.5 shrink-0" /> You need at least one active medicine and one uploaded prescription before checkout. MediPack does not suggest medicines or doses.
          </div>
        </div>
      ) : (
        <CheckoutClient
          tabletsPerDay={tabletsPerDay}
          pricing={pricingFromSettings(settings)}
          startDate={startDate}
          coverageStart={coverageStart}
          coverageEnd={coverageEnd}
          profile={{
            addressLine: profile?.address_line ?? "",
            city: profile?.city ?? "Mumbai",
            state: profile?.state ?? "Maharashtra",
            pincode: profile?.pincode ?? "",
          }}
          prescriptions={prescriptions.map((rx) => ({ id: rx.id, fileName: rx.file_name, status: rx.status, createdAt: rx.created_at }))}
          gatewayLive={razorpayConfigured(env)}
        />
      )}
    </div>
  );
}
