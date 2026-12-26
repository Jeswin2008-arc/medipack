import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { CaregiverProfileForm } from "@/components/CaregiverPanel";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My profile" };

export default async function CaregiverProfilePage() {
  const user = await requireUser(["caregiver"]);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Caregiver account" title="My Profile" subtitle="Update your contact details. Your name and email are visible to the patients who link to you." />
      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <CaregiverProfileForm initial={{ fullName: user.full_name, email: user.email, phone: user.phone ?? "" }} />
        <aside className="space-y-5">
          <section className="card p-5 md:p-6">
            <h2 className="text-lg font-extrabold text-navy">Account security</h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600">
              <li>• Your session is private and ends when you use <strong>Secure logout</strong>.</li>
              <li>• Never share your password. Patients share a separate caregiver code, not a password.</li>
              <li>• You can unlink from a patient at any time from the Family Overview page.</li>
              <li>• Forgot your password? Log out, then use <strong>Forgot password?</strong> on the login page.</li>
            </ul>
          </section>
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm leading-relaxed text-rose-900">
            <h3 className="font-extrabold">Emergency and missed-dose safety</h3>
            <p className="mt-2">If a dose is missed, never advise an extra dose. Ask the patient to follow the prescription or contact a healthcare professional if you are unsure. In an emergency, call your doctor or the nearest hospital.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
