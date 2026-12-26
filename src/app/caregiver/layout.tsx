import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getUnreadCount } from "@/lib/data";
import { AppShell } from "@/components/AppShell";

export default async function CaregiverLayout({ children }: { children: ReactNode }) {
  const user = await requireUser(["caregiver"]);
  const db = await getDb();
  const unread = await getUnreadCount(db, user.id);
  return (
    <AppShell user={user} unreadCount={unread}>
      {children}
    </AppShell>
  );
}
