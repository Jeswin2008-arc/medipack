import type { Metadata } from "next";
import { CalendarCheck, UserRound, Users } from "lucide-react";
import { PageHeader, StatCard, EmptyState } from "@/components/ui";
import { CustomerToggle } from "@/components/AdminPanels";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getCustomers } from "@/lib/data";
import { dateLabel, todayIST } from "@/lib/format";

export const metadata: Metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  await requireUser(["admin"]);
  const db = await getDb();
  const customers = await getCustomers(db);
  const today = todayIST();
  const activeToday = customers.filter((c) => c.is_active === 1);
  const withPlan = customers.filter((c) => c.active_plan_end && c.active_plan_end >= today);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="People" title="Registered Customers" subtitle="View patient accounts, contact details, order counts, active plan expiry and account status. Disabling an account signs the patient out and blocks login." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total patients" value={customers.length} icon={<Users size={22} />} />
        <StatCard label="Active accounts" value={activeToday.length} hint="Patients who can log in" icon={<UserRound size={22} />} tone="bg-mint text-green-dark" />
        <StatCard label="With an active plan" value={withPlan.length} hint="Subscription end date is today or later" icon={<CalendarCheck size={22} />} tone="bg-amber-50 text-amber-700" />
      </div>
      <section className="card overflow-hidden">
        {customers.length === 0 ? (
          <div className="p-6"><EmptyState icon={<Users size={26} />} title="No customers yet" text="Patients who create an account will appear here." /></div>
        ) : (
          <div className="table-wrap" style={{ border: 0 }}>
            <table className="data-table" style={{ minWidth: 1080 }}>
              <thead><tr><th>Patient</th><th>Contact</th><th>Age / City</th><th>Orders</th><th>Active plan ends</th><th>Caregiver code</th><th>Joined</th><th>Status</th><th>Account action</th></tr></thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id}>
                    <td><p className="font-extrabold text-navy">{customer.full_name}</p><p className="mt-0.5 text-xs text-slate-500">{customer.email}</p></td>
                    <td>{customer.phone ?? "—"}<p className="mt-0.5 text-xs text-slate-500">Emergency: {customer.emergency_contact_name ?? "not added"}</p></td>
                    <td>{customer.age ? `${customer.age} yrs` : "—"}<p className="mt-0.5 text-xs text-slate-500">{[customer.city, customer.state].filter(Boolean).join(", ") || "—"}</p></td>
                    <td className="font-extrabold text-navy">{customer.order_count}</td>
                    <td>{customer.active_plan_end && customer.active_plan_end >= today ? <span className="rounded-full bg-mint px-2.5 py-1 text-xs font-extrabold text-green-dark">{dateLabel(customer.active_plan_end)}</span> : <span className="text-xs text-slate-500">No active plan</span>}</td>
                    <td><code className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-navy">{customer.caregiver_code ?? "—"}</code></td>
                    <td>{dateLabel(customer.created_at.slice(0, 10))}</td>
                    <td><span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${customer.is_active === 1 ? "bg-mint text-green-dark" : "bg-rose-100 text-rose-800"}`}>{customer.is_active === 1 ? "Active" : "Disabled"}</span></td>
                    <td><CustomerToggle userId={customer.id} name={customer.full_name} isActive={customer.is_active === 1} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs leading-relaxed text-slate-500">Administrators can view account and plan details needed for support. Prescription files are private to the patient, linked caregivers, the assigned pharmacy and authorized administrators. Do not share health information outside authorized support work.</p>
    </div>
  );
}
