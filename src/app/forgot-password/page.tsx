import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Forgot your password?" subtitle="Enter the email address linked to your MediPack account. We will prepare a one-time reset link that expires in 30 minutes.">
      <ForgotForm />
    </AuthShell>
  );
}
