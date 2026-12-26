import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Log in to see today's packets, confirm doses, or manage your pharmacy or care team.">
      <LoginForm />
    </AuthShell>
  );
}
