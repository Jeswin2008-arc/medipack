import { PageHeader } from "@/components/ui";
import { SupportPanel } from "@/components/SupportPanel";
import { requireUser } from "@/lib/auth";
import { getDb, getSettings } from "@/lib/db";
import { getComplaintsForUser, getOrdersForPatient } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function CustomerSupportPage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  const [orders, complaints, settings] = await Promise.all([getOrdersForPatient(db, user.id), getComplaintsForUser(db, user.id), getSettings(db)]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer support"
        title="Help & Support"
        subtitle="Ask a question, report a problem with a packet or delivery, or send feedback. You can also call or email our support team directly."
      />
      <SupportPanel
        orders={orders.map((o) => ({ id: o.id, orderNumber: o.order_number }))}
        complaints={complaints}
        supportPhone={settings.support_phone}
        supportEmail={settings.support_email}
        supportHours={settings.support_hours}
      />
    </div>
  );
}
