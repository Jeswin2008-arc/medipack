import type { Metadata } from "next";
import { MessageSquareWarning, ShieldCheck } from "lucide-react";
import { PageHeader, EmptyState } from "@/components/ui";
import { ComplaintAdminCard } from "@/components/AdminPanels";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getAllComplaints } from "@/lib/data";

export const metadata: Metadata = { title: "Complaints" };
export const dynamic = "force-dynamic";

export default async function AdminComplaintsPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const complaints = await getAllComplaints(db);
  const open = complaints.filter((c) => c.status === "open").length;
  const inReview = complaints.filter((c) => c.status === "in_review").length;
  const resolved = complaints.filter((c) => c.status === "resolved").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer care"
        title="Complaints & Feedback"
        subtitle="Read messages from patients and public contact forms. Reply clearly, update the status, and resolve the issue. Replies appear in the customer's Help & Support page and as a notification."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card flex items-center justify-between p-5"><div><p className="text-sm font-bold text-slate-500">Open</p><p className="mt-1 text-3xl font-extrabold text-amber-700">{open}</p></div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><MessageSquareWarning size={22} /></span></div>
        <div className="card flex items-center justify-between p-5"><div><p className="text-sm font-bold text-slate-500">In review</p><p className="mt-1 text-3xl font-extrabold text-brand">{inReview}</p></div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-soft text-brand"><MessageSquareWarning size={22} /></span></div>
        <div className="card flex items-center justify-between p-5"><div><p className="text-sm font-bold text-slate-500">Resolved</p><p className="mt-1 text-3xl font-extrabold text-green-dark">{resolved}</p></div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-mint text-green-dark"><ShieldCheck size={22} /></span></div>
      </div>

      {complaints.length === 0 ? (
        <div className="card p-6"><EmptyState icon={<MessageSquareWarning size={26} />} title="No complaints or feedback yet" text="Messages sent by customers and visitors through Contact Us will appear here." /></div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {complaints.map((complaint) => <ComplaintAdminCard key={complaint.id} complaint={complaint} />)}
        </div>
      )}

      <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-500">Do not include another patient&apos;s personal or medical information in a reply. For a complaint about clinical care or a possible medicine error, ask the customer to contact their doctor or pharmacist immediately and record the action taken.</p>
    </div>
  );
}
