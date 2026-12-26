import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Building2, ExternalLink, FileText, Mail, MapPin, Phone, ShieldAlert, Users } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui";
import { PharmacyAdminActions } from "@/components/AdminPanels";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAllPharmacies } from "@/lib/data";
import { dateLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Pharmacies" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-mint text-green-dark",
  rejected: "bg-rose-100 text-rose-800",
};

export default async function AdminPharmaciesPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const pharmacies = await getAllPharmacies(db);
  const pending = pharmacies.filter((p) => p.status === "pending");
  const approved = pharmacies.filter((p) => p.status === "approved");
  const rejected = pharmacies.filter((p) => p.status === "rejected");

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pharmacy partner network"
        title="Registered Pharmacies"
        subtitle="Review pharmacy licence documents and approve, reject or revoke partners. Only approved pharmacies can receive orders, verify prescriptions or prepare packets."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Approved partners" value={approved.length} icon={<BadgeCheck size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="Waiting for approval" value={pending.length} hint="Review licence details before approving" icon={<Building2 size={22} />} tone="bg-amber-50 text-amber-700" />
        <StatCard label="Rejected / revoked" value={rejected.length} icon={<ShieldAlert size={22} />} tone="bg-rose-50 text-rose-700" />
      </div>

      {pharmacies.length === 0 ? (
        <div className="card p-6"><EmptyState icon={<Building2 size={26} />} title="No pharmacies registered" text="Pharmacy partners appear here after sign-up." /></div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {pharmacies.map((pharmacy) => {
            const fileUrl = pharmacy.licence_document_key ? `/api/file?key=${encodeURIComponent(pharmacy.licence_document_key)}` : "";
            return (
              <article key={pharmacy.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-5 md:px-6">
                  <div className="flex items-start gap-3.5">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${pharmacy.status === "approved" ? "bg-mint text-green-dark" : pharmacy.status === "rejected" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}><Building2 size={24} /></span>
                    <div>
                      <h2 className="text-xl font-extrabold text-navy">{pharmacy.name}</h2>
                      <p className="mt-0.5 text-sm text-slate-600">Owner: {pharmacy.owner_name} · {pharmacy.owner_email}</p>
                      <p className="mt-0.5 text-xs text-slate-500">Registered {dateLabel(pharmacy.created_at.slice(0, 10))}</p>
                    </div>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_TONE[pharmacy.status]}`}>{pharmacy.status === "pending" ? "Pending approval" : pharmacy.status === "approved" ? "Approved" : "Rejected"}</span>
                </div>

                <div className="space-y-4 p-5 md:p-6">
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 p-3.5">
                      <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Licence number</dt>
                      <dd className="mt-1 font-mono text-sm font-extrabold text-navy">{pharmacy.licence_number}</dd>
                    </div>
                    <div className="rounded-2xl bg-slate-50 p-3.5">
                      <dt className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Licence document</dt>
                      <dd className="mt-1">
                        {fileUrl ? (
                          <a href={fileUrl} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1.5 text-sm"><FileText size={15} /> {pharmacy.licence_file_name || "View licence"} <ExternalLink size={13} /></a>
                        ) : (
                          <span className="text-sm font-bold text-amber-800">Not uploaded yet</span>
                        )}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><MapPin size={14} /> Address</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-navy">{[pharmacy.address, pharmacy.city, pharmacy.state, pharmacy.pincode].filter(Boolean).join(", ") || "Not provided"}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><Phone size={14} /> Contact phone</dt>
                      <dd className="mt-1 text-sm font-semibold text-navy">{pharmacy.contact_phone ? <a href={`tel:${pharmacy.contact_phone.replace(/\s/g, "")}`} className="link">{pharmacy.contact_phone}</a> : "Not provided"}</dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500"><Mail size={14} /> Contact email</dt>
                      <dd className="mt-1 break-all text-sm font-semibold text-navy">{pharmacy.contact_email ?? pharmacy.owner_email ?? "Not provided"}</dd>
                    </div>
                  </dl>

                  {pharmacy.rejection_reason && <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-900"><strong>Last rejection reason:</strong> {pharmacy.rejection_reason}</p>}

                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">Approval decision</p>
                    <PharmacyAdminActions pharmacyId={pharmacy.id} pharmacyName={pharmacy.name} status={pharmacy.status} hasLicence={Boolean(pharmacy.licence_document_key)} />
                  </div>

                  {pharmacy.status === "approved" && (
                    <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500"><Users size={15} className="mt-0.5 shrink-0" /> Approved pharmacies receive paid orders from patients in their service area and can verify prescriptions, record batches and prepare packets. Revoking approval stops new work but keeps historical records intact.</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-sm leading-relaxed text-navy-700">
        <span>Opening a licence document is logged in the audit trail. Documents are private and are served only to the owning pharmacy and administrators.</span>
        <Link href="/admin" className="font-extrabold underline">Back to overview</Link>
      </div>
    </div>
  );
}
