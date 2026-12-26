import "server-only";
import type { D1Database } from "@cloudflare/workers-types";
import type { OrderRow, SessionUser } from "./types";

export async function canViewOrder(db: D1Database, user: SessionUser, order: OrderRow, allowCaregiver = true) {
  if (user.role === "admin") return true;
  if (order.patient_user_id === user.id) return true;
  if (user.role === "pharmacy") {
    const pharmacy = await db.prepare("SELECT id FROM pharmacies WHERE user_id = ?").bind(user.id).first<{ id: string }>();
    return Boolean(pharmacy && pharmacy.id === order.pharmacy_id);
  }
  if (allowCaregiver && user.role === "caregiver") {
    const link = await db.prepare("SELECT id FROM caregiver_connections WHERE caregiver_user_id = ? AND patient_user_id = ? AND status = 'active'").bind(user.id, order.patient_user_id).first();
    return Boolean(link);
  }
  return false;
}

export async function canViewPatientSchedule(db: D1Database, user: SessionUser, patientUserId: string) {
  if (user.role === "admin" || user.id === patientUserId) return true;
  if (user.role === "caregiver") {
    const link = await db.prepare("SELECT id FROM caregiver_connections WHERE caregiver_user_id = ? AND patient_user_id = ? AND status = 'active'").bind(user.id, patientUserId).first();
    return Boolean(link);
  }
  return false;
}
