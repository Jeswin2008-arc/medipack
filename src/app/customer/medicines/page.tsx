import { PageHeader } from "@/components/ui";
import { MedicineManager } from "@/components/MedicineManager";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getMedicines, getPrescriptions } from "@/lib/data";
import { todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CustomerMedicinesPage() {
  const user = await requireUser(["customer"]);
  const db = await getDb();
  const [medicines, prescriptions] = await Promise.all([getMedicines(db, user.id), getPrescriptions(db, user.id)]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Medicine management"
        title="My Medicines"
        subtitle="Enter every medicine exactly as your doctor prescribed it. MediPack automatically groups them into morning, afternoon and night packets using the timings you enter."
      />
      <MedicineManager medicines={medicines} prescriptions={prescriptions} today={todayIST()} />
    </div>
  );
}
