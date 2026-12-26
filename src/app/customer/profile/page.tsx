import { HeartHandshake, Users } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { ProfileForm } from "@/components/ProfileForm";
import { ActionButton } from "@/components/ActionButton";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getLinkedCaregiversForPatient, getPatientProfile } from "@/lib/data";
import { dateLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CustomerProfilePage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  const [profile, caregivers] = await Promise.all([getPatientProfile(db, user.id), getLinkedCaregiversForPatient(db, user.id)]);
  const initial = {
    fullName: user.full_name,
    email: user.email,
    phone: user.phone ?? "",
    age: profile?.age ? String(profile.age) : "",
    contactNumber: profile?.contact_number ?? user.phone ?? "",
    addressLine: profile?.address_line ?? "",
    city: profile?.city ?? "",
    state: profile?.state ?? "",
    pincode: profile?.pincode ?? "",
    emergencyContactName: profile?.emergency_contact_name ?? "",
    emergencyContactPhone: profile?.emergency_contact_phone ?? "",
    largeText: false,
    highContrast: false,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account & care team"
        title="Profile & Caregiver"
        subtitle="Keep your personal, delivery and emergency details up to date. Share your caregiver code so a trusted family member can help you follow your medicine routine."
      />

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <ProfileForm initial={initial} caregiverCode={profile?.caregiver_code} />

        <div className="space-y-6">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><Users size={21} className="text-brand" /> Linked caregivers</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">Linked caregivers can see your medicines, daily packets, delivery updates and missed-dose alerts. They cannot change your medicines or place orders for you.</p>
            {caregivers.length === 0 ? (
              <div className="mt-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-7 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand shadow-sm"><HeartHandshake size={23} /></span>
                <p className="mt-3 font-extrabold text-navy">No caregiver linked yet</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-500">Ask your family member to create a caregiver account and enter the code above.</p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {caregivers.map((cg) => (
                  <li key={cg.id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint font-extrabold text-green-dark">{cg.full_name.charAt(0)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-navy">{cg.full_name}</p>
                        <p className="truncate text-xs text-slate-500">{cg.email}{cg.phone ? ` · ${cg.phone}` : ""}</p>
                        <p className="mt-1 text-xs text-slate-500">Linked {dateLabel(cg.created_at.slice(0, 10))}</p>
                      </div>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <ActionButton action="caregiver.unlink" payload={{ connectionId: cg.id }} className="btn btn-danger btn-sm" busyText="Removing…" confirmText={`Remove ${cg.full_name}'s access to your medicines, packets and alerts?`}>Remove access</ActionButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-sky-mid bg-sky-soft/70 p-5 text-sm leading-relaxed text-navy-700">
            <h3 className="font-extrabold text-navy">How caregiver linking works</h3>
            <ol className="mt-2.5 list-decimal space-y-2 pl-5">
              <li>Copy your caregiver code above.</li>
              <li>Share it privately with your family member or caregiver.</li>
              <li>They create a caregiver account and enter the code on their overview page.</li>
              <li>You can remove their access at any time on this page.</li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
