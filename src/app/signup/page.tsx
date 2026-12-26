import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { SignupForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  const params = await searchParams;
  return (
    <AuthShell
      title="Create your MediPack account"
      subtitle="Choose your role below. Patients can add medicines and plans. Caregivers can link to a patient. Pharmacies need licence approval."
      wide
    >
      <SignupForm initialRole={params.role} />
    </AuthShell>
  );
}
