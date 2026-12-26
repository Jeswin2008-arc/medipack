import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { ResetForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  return (
    <AuthShell title="Choose a new password" subtitle="Create a new password for your account. The reset link works only once.">
      <ResetForm token={params.token ?? ""} />
    </AuthShell>
  );
}
