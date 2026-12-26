import type { Metadata } from "next";
import { ChartColumn, ClipboardList, CreditCard, FileText, ShieldCheck, Users } from "lucide-react";
import { PageHeader, StatCard } from "@/components/ui";
import { SettingsForm } from "@/components/AdminPanels";
import { requireUser } from "@/lib/auth";
import { getDb, getEnv, getSettings } from "@/lib/db";
import { getAdminStats, getAllAuditLogs } from "@/lib/data";
import { razorpayConfigured } from "@/lib/razorpay";
import { dateTimeLabel, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Settings & reports" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const [settings, env, stats, audits] = await Promise.all([getSettings(db), getEnv(), getAdminStats(db), getAllAuditLogs(db, 40)]);
  const gatewayLive = razorpayConfigured(env);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform administration"
        title="Settings & Reports"
        subtitle="Manage support contacts, plan charges and reminder timing. Review the audit trail and platform totals. Changes take effect for new orders immediately."
      />

      <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <SettingsForm settings={settings} gatewayLive={gatewayLive} />

        <aside className="space-y-6">
          <section className="card p-5 md:p-6">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-navy"><ChartColumn size={20} className="text-brand" /> Platform report</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">Live totals from the database at the time this page loaded.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <StatCard label="Patients" value={stats.customers} icon={<Users size={20} />} />
              <StatCard label="Paid orders" value={stats.orders} icon={<ClipboardList size={20} />} tone="bg-indigo-50 text-indigo-700" />
              <StatCard label="Revenue" value={inr(stats.revenue)} icon={<CreditCard size={20} />} tone="bg-amber-50 text-amber-700" />
              <StatCard label="Active plans" value={stats.activePlans} icon={<FileText size={20} />} tone="bg-mint text-green-dark" />
            </div>
            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <p className="font-extrabold text-navy">Payment mode</p>
              <p className="mt-1 leading-relaxed text-slate-600">{gatewayLive ? "Razorpay live keys are configured. Checkout creates a Razorpay order and verifies the payment signature on the server." : "Demo mode is active. No real money is charged. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET as project secrets to enable Razorpay."}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-mint-strong bg-mint/70 p-5 text-sm leading-relaxed text-green-dark">
            <h3 className="flex items-center gap-2 font-extrabold"><ShieldCheck size={19} /> Healthcare safety rules</h3>
            <ul className="mt-2.5 space-y-2">
              <li>• MediPack never recommends medicines, doses or treatment changes.</li>
              <li>• Prescription verification by an approved pharmacy is mandatory before dispensing.</li>
              <li>• Batch expiry must be on or after the plan end date; packets never carry an expiry beyond a batch expiry.</li>
              <li>• Missed-dose messages never advise an extra dose.</li>
              <li>• Prescription and licence files stay private and are access-checked on every request.</li>
            </ul>
          </section>
        </aside>
      </div>

      <section className="card p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><ShieldCheck size={21} className="text-green" /> Audit trail (latest 40 actions)</h2>
        <p className="mt-1 text-sm text-slate-600">Actions by patients, caregivers, pharmacy partners and administrators are recorded for accountability.</p>
        {audits.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No audit entries yet.</p>
        ) : (
          <div className="table-wrap mt-4">
            <table className="data-table" style={{ minWidth: 840 }}>
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>
                {audits.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap text-xs text-slate-500">{dateTimeLabel(log.created_at)}</td>
                    <td className="font-semibold text-navy">{log.actor_name ?? "System"}</td>
                    <td><code className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-navy">{log.action}</code></td>
                    <td className="text-xs text-slate-600">{log.entity_type}{log.entity_id ? ` · ${log.entity_id.slice(0, 12)}` : ""}</td>
                    <td className="max-w-[380px] text-sm leading-relaxed text-slate-600">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
