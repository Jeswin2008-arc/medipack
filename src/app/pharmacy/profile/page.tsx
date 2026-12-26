import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, BadgeCheck, CheckCircle2, Clock, ShieldCheck, Upload } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui";
import { PharmacyProfileForm } from "@/components/PharmacyProfileForm";
import { requireUser } from "@/lib/auth";
import { getDb, getSettings } from "@/lib/db";
import { getPharmacyByUserId } from "@/lib/data";

export const metadata: Metadata = { title: "Pharmacy & licence" };
export const dynamic = "force-dynamic";

export default async function PharmacyProfilePage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await requireUser(["pharmacy"]);
  const params = await searchParams;
  const db = await getDb();
  const [pharmacy, settings] = await Promise.all([getPharmacyByUserId(db, user.id), getSettings(db)]);

  if (!pharmacy) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Pharmacy partner" title="Pharmacy & Licence" />
        <div className="card p-6"><EmptyState icon={<AlertTriangle size={26} />} title="Pharmacy profile not found" text="Your account exists but has no pharmacy record. Contact MediPack support for help." action={<a href={`mailto:${settings.support_email}`} className="btn btn-primary">Email support</a>} /></div>
      </div>
    );
  }

  const initial = {
    ownerName: user.full_name,
    email: user.email,
    pharmacyName: pharmacy.name,
    licenceNumber: pharmacy.licence_number,
    contactPhone: pharmacy.contact_phone ?? user.phone ?? "",
    address: pharmacy.address ?? "",
    city: pharmacy.city ?? "",
    state: pharmacy.state ?? "",
    pincode: pharmacy.pincode ?? "",
    licenceDocumentKey: pharmacy.licence_document_key ?? "",
    licenceFileName: pharmacy.licence_file_name ?? "",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pharmacy partner"
        title="Pharmacy & Licence"
        subtitle="Keep your pharmacy details and licence document current. Changes to the licence number or document need administrator approval again before you can receive orders."
        actions={<Link href="/pharmacy" className="btn btn-secondary min-h-[46px]">Back to overview</Link>}
      />

      {params.new === "1" && (
        <div className="flex items-start gap-3 rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-sm leading-relaxed text-navy-700">
          <Upload size={20} className="mt-0.5 shrink-0" /> <span><strong>Welcome to MediPack.</strong> Your account is created. Upload a clear copy of your pharmacy licence below. An administrator will review it before your dashboard unlocks customer orders.</span>
        </div>
      )}

      {pharmacy.status === "pending" && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">
          <Clock size={20} className="mt-0.5 shrink-0" /> <span><strong>Approval pending.</strong> {pharmacy.licence_document_key ? "Your licence is waiting for administrator review. You will get a notification when a decision is made." : "No licence document is on file yet. Upload it below so an administrator can review your pharmacy."}</span>
        </div>
      )}
      {pharmacy.status === "rejected" && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm leading-relaxed text-rose-900">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" /> <span><strong>Licence not approved.</strong> {pharmacy.rejection_reason || "Please check your details and upload a clear licence document."} Update your details and upload a valid document below to request review again.</span>
        </div>
      )}
      {pharmacy.status === "approved" && (
        <div className="flex items-start gap-3 rounded-2xl border border-mint-strong bg-mint px-4 py-3.5 text-sm leading-relaxed text-green-dark">
          <BadgeCheck size={20} className="mt-0.5 shrink-0" /> <span><strong>Approved partner.</strong> Your pharmacy is approved to receive orders and verify prescriptions. Keep your licence details up to date.</span>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <PharmacyProfileForm initial={initial} />

        <aside className="space-y-5">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ShieldCheck size={20} className="text-green" /> Approval checklist</h2>
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> Pharmacy name and licence number are complete and match the document.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> Licence photo or PDF is clear and readable.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> Address and contact phone are correct.</li>
              <li className="flex items-start gap-2"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-green" /> The licence is genuine and currently valid.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-sky-mid bg-sky-soft/70 p-5 text-sm leading-relaxed text-navy-700">
            <h3 className="font-extrabold text-navy">What happens after you save?</h3>
            <p className="mt-2">If you changed the licence number or uploaded a new licence document, your status becomes <strong>Pending</strong> and an administrator is notified. If you only changed the address or phone number, your current approval stays the same.</p>
          </section>

          <section className="card p-5 text-sm leading-relaxed text-slate-600">
            <h3 className="font-extrabold text-navy">Need help?</h3>
            <p className="mt-2">Contact MediPack partner support at <a href={`mailto:${settings.support_email}`} className="link">{settings.support_email}</a> or call <a href={`tel:${settings.support_phone.replace(/\s/g, "")}`} className="link">{settings.support_phone}</a> ({settings.support_hours}).</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
