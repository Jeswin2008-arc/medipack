import "server-only";
import type { D1Database } from "@cloudflare/workers-types";
import { todayIST } from "./format";
import type {
  ComplaintRow,
  DailyPacketRow,
  DeliveryRow,
  MedicineBatchRow,
  MedicineRow,
  NotificationRow,
  OrderRow,
  PacketItemRow,
  PatientProfile,
  PaymentRow,
  PharmacyRow,
  PrescriptionRow,
  ScheduleRow,
  SubscriptionRow,
} from "./types";

const ORDER_SELECT = `
SELECT o.*,
       ph.name AS pharmacy_name,
       s.plan_days AS plan_days,
       s.start_date AS plan_start,
       s.end_date AS plan_end,
       s.status AS subscription_status,
       rx.status AS prescription_status,
       rx.file_name AS prescription_file_name,
       rx.file_key AS prescription_file_key,
       pu.full_name AS patient_name,
       pu.email AS patient_email,
       pu.phone AS patient_phone,
       (SELECT COUNT(*) FROM daily_packets dp WHERE dp.order_id = o.id) AS packet_count
FROM orders o
LEFT JOIN pharmacies ph ON ph.id = o.pharmacy_id
LEFT JOIN subscriptions s ON s.id = o.subscription_id
LEFT JOIN prescriptions rx ON rx.id = o.prescription_id
LEFT JOIN users pu ON pu.id = o.patient_user_id
`;

export async function getPatientProfile(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT pp.*, u.full_name, u.email
       FROM patient_profiles pp JOIN users u ON u.id = pp.user_id
       WHERE pp.user_id = ?`,
    )
    .bind(userId)
    .first<PatientProfile>();
}

export async function listProfilesForPatients(db: D1Database, patientIds: string[]) {
  if (patientIds.length === 0) return [] as PatientProfile[];
  const placeholders = patientIds.map(() => "?").join(",");
  return (
    await db
      .prepare(
        `SELECT pp.*, u.full_name, u.email FROM patient_profiles pp JOIN users u ON u.id = pp.user_id
         WHERE pp.user_id IN (${placeholders})`,
      )
      .bind(...patientIds)
      .all<PatientProfile>()
  ).results;
}

export async function getMedicines(db: D1Database, patientUserId: string): Promise<MedicineRow[]> {
  const medicines = (
    await db
      .prepare(
        `SELECT m.*, p.status AS prescription_status, p.file_name AS prescription_file_name, p.file_key AS prescription_file_key
         FROM medicines m LEFT JOIN prescriptions p ON p.id = m.prescription_id
         WHERE m.patient_user_id = ? ORDER BY m.is_active DESC, m.created_at DESC`,
      )
      .bind(patientUserId)
      .all<MedicineRow>()
  ).results;
  const schedules = (
    await db
      .prepare("SELECT * FROM medicine_schedules WHERE patient_user_id = ? ORDER BY CASE slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END")
      .bind(patientUserId)
      .all<ScheduleRow>()
  ).results;
  return medicines.map((m) => ({ ...m, schedules: schedules.filter((s) => s.medicine_id === m.id) }));
}

export async function getPrescriptions(db: D1Database, patientUserId: string): Promise<PrescriptionRow[]> {
  return (
    await db
      .prepare("SELECT * FROM prescriptions WHERE patient_user_id = ? ORDER BY created_at DESC")
      .bind(patientUserId)
      .all<PrescriptionRow>()
  ).results;
}

export async function getOrdersForPatient(db: D1Database, userId: string): Promise<OrderRow[]> {
  return (
    await db
      .prepare(`${ORDER_SELECT} WHERE o.patient_user_id = ? ORDER BY o.created_at DESC`)
      .bind(userId)
      .all<OrderRow>()
  ).results;
}

export async function getOrderById(db: D1Database, orderId: string): Promise<OrderRow | null> {
  return db.prepare(`${ORDER_SELECT} WHERE o.id = ?`).bind(orderId).first<OrderRow>();
}

export async function getOrdersForPharmacy(db: D1Database, pharmacyId: string): Promise<OrderRow[]> {
  return (
    await db
      .prepare(`${ORDER_SELECT} WHERE o.pharmacy_id = ? AND o.payment_status = 'paid' ORDER BY o.created_at DESC`)
      .bind(pharmacyId)
      .all<OrderRow>()
  ).results;
}

export async function getAllOrders(db: D1Database): Promise<OrderRow[]> {
  return (await db.prepare(`${ORDER_SELECT} ORDER BY o.created_at DESC`).all<OrderRow>()).results;
}

async function attachPacketItems(db: D1Database, packets: DailyPacketRow[], whereSql: string, binds: unknown[]): Promise<DailyPacketRow[]> {
  if (packets.length === 0) return packets;
  const items = (await db.prepare(`SELECT * FROM packet_items WHERE packet_id IN (${whereSql}) ORDER BY rowid`).bind(...binds).all<PacketItemRow>()).results;
  const grouped = new Map<string, PacketItemRow[]>();
  for (const item of items) {
    const list = grouped.get(item.packet_id) ?? [];
    list.push(item);
    grouped.set(item.packet_id, list);
  }
  return packets.map((p) => {
    const packetItems = grouped.get(p.id) ?? [];
    return { ...p, items: packetItems, total_tablets: packetItems.reduce((sum, item) => sum + item.quantity, 0) };
  });
}

export async function getPacketsForOrder(db: D1Database, orderId: string): Promise<DailyPacketRow[]> {
  const packets = (
    await db
      .prepare(
        `SELECT dp.*, u.full_name AS patient_name, o.order_number, ph.name AS pharmacy_name, s.end_date AS plan_end
         FROM daily_packets dp
         JOIN orders o ON o.id = dp.order_id
         JOIN users u ON u.id = dp.patient_user_id
         LEFT JOIN pharmacies ph ON ph.id = o.pharmacy_id
         LEFT JOIN subscriptions s ON s.id = o.subscription_id
         WHERE dp.order_id = ?
         ORDER BY dp.day_number,
           CASE dp.slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END`,
      )
      .bind(orderId)
      .all<DailyPacketRow>()
  ).results;
  return attachPacketItems(db, packets, "SELECT id FROM daily_packets WHERE order_id = ?", [orderId]);
}

export async function getPacketsForPatientOnDate(db: D1Database, patientUserId: string, date: string): Promise<DailyPacketRow[]> {
  const packets = (
    await db
      .prepare(
        `SELECT dp.*, u.full_name AS patient_name, o.order_number, ph.name AS pharmacy_name, s.end_date AS plan_end
         FROM daily_packets dp
         JOIN orders o ON o.id = dp.order_id
         JOIN users u ON u.id = dp.patient_user_id
         LEFT JOIN pharmacies ph ON ph.id = o.pharmacy_id
         LEFT JOIN subscriptions s ON s.id = o.subscription_id
         WHERE dp.patient_user_id = ? AND dp.packet_date = ? AND o.status = 'delivered'
         ORDER BY CASE dp.slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END`,
      )
      .bind(patientUserId, date)
      .all<DailyPacketRow>()
  ).results;
  return attachPacketItems(db, packets, "SELECT id FROM daily_packets WHERE patient_user_id = ? AND packet_date = ?", [patientUserId, date]);
}

export async function getPacketByToken(db: D1Database, token: string): Promise<DailyPacketRow | null> {
  const packet = await db
    .prepare(
      `SELECT dp.*, u.full_name AS patient_name, o.order_number, ph.name AS pharmacy_name, s.end_date AS plan_end
       FROM daily_packets dp
       JOIN orders o ON o.id = dp.order_id
       JOIN users u ON u.id = dp.patient_user_id
       LEFT JOIN pharmacies ph ON ph.id = o.pharmacy_id
       LEFT JOIN subscriptions s ON s.id = o.subscription_id
       WHERE dp.qr_token = ?`,
    )
    .bind(token)
    .first<DailyPacketRow>();
  if (!packet) return null;
  const items = (await db.prepare("SELECT * FROM packet_items WHERE packet_id = ? ORDER BY rowid").bind(packet.id).all<PacketItemRow>()).results;
  return { ...packet, items, total_tablets: items.reduce((sum, item) => sum + item.quantity, 0) };
}

export async function getNotifications(db: D1Database, userId: string, limit = 50): Promise<NotificationRow[]> {
  return (
    await db
      .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?")
      .bind(userId, limit)
      .all<NotificationRow>()
  ).results;
}

export async function getUnreadCount(db: D1Database, userId: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0").bind(userId).first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export interface LinkedPatient {
  patient_user_id: string;
  full_name: string;
  email: string;
  age: number | null;
  contact_number: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  connection_id: string;
  connection_status: string;
}

export async function getLinkedPatients(db: D1Database, caregiverUserId: string): Promise<LinkedPatient[]> {
  return (
    await db
      .prepare(
        `SELECT cc.id AS connection_id, cc.status AS connection_status, cc.patient_user_id,
                u.full_name, u.email, pp.age, pp.contact_number, pp.address_line, pp.city, pp.state, pp.pincode,
                pp.emergency_contact_name, pp.emergency_contact_phone
         FROM caregiver_connections cc
         JOIN users u ON u.id = cc.patient_user_id
         LEFT JOIN patient_profiles pp ON pp.user_id = cc.patient_user_id
         WHERE cc.caregiver_user_id = ? AND cc.status = 'active'
         ORDER BY cc.created_at DESC`,
      )
      .bind(caregiverUserId)
      .all<LinkedPatient>()
  ).results;
}

export async function getLinkedCaregiversForPatient(db: D1Database, patientUserId: string) {
  return (
    await db
      .prepare(
        `SELECT cc.id, cc.created_at, u.full_name, u.email, u.phone
         FROM caregiver_connections cc JOIN users u ON u.id = cc.caregiver_user_id
         WHERE cc.patient_user_id = ? AND cc.status = 'active' ORDER BY cc.created_at DESC`,
      )
      .bind(patientUserId)
      .all<{ id: string; created_at: string; full_name: string; email: string; phone: string | null }>()
  ).results;
}

export async function getMissedPacketsForCaregiver(db: D1Database, caregiverUserId: string, limit = 15): Promise<DailyPacketRow[]> {
  return (
    await db
      .prepare(
        `SELECT dp.*, u.full_name AS patient_name, o.order_number, ph.name AS pharmacy_name
         FROM daily_packets dp
         JOIN caregiver_connections cc ON cc.patient_user_id = dp.patient_user_id AND cc.status = 'active'
         JOIN users u ON u.id = dp.patient_user_id
         JOIN orders o ON o.id = dp.order_id
         LEFT JOIN pharmacies ph ON ph.id = o.pharmacy_id
         WHERE cc.caregiver_user_id = ? AND dp.status = 'missed'
         ORDER BY dp.packet_date DESC, dp.day_number DESC LIMIT ?`,
      )
      .bind(caregiverUserId, limit)
      .all<DailyPacketRow>()
  ).results;
}

export async function getDeliveriesForPatient(db: D1Database, userId: string): Promise<DeliveryRow[]> {
  return (
    await db
      .prepare(
        `SELECT d.*, o.order_number, o.total_amount, o.delivery_city, o.status AS order_status, u.full_name AS patient_name
         FROM deliveries d JOIN orders o ON o.id = d.order_id JOIN users u ON u.id = o.patient_user_id
         WHERE o.patient_user_id = ? ORDER BY d.created_at DESC`,
      )
      .bind(userId)
      .all<DeliveryRow>()
  ).results;
}

export async function getAllDeliveries(db: D1Database): Promise<DeliveryRow[]> {
  return (
    await db
      .prepare(
        `SELECT d.*, o.order_number, o.total_amount, o.delivery_city, o.status AS order_status, u.full_name AS patient_name
         FROM deliveries d JOIN orders o ON o.id = d.order_id JOIN users u ON u.id = o.patient_user_id
         ORDER BY d.created_at DESC`,
      )
      .all<DeliveryRow>()
  ).results;
}

export async function getComplaintsForUser(db: D1Database, userId: string): Promise<ComplaintRow[]> {
  return (
    await db
      .prepare(
        `SELECT c.*, o.order_number FROM complaints c LEFT JOIN orders o ON o.id = c.order_id
         WHERE c.user_id = ? ORDER BY c.created_at DESC`,
      )
      .bind(userId)
      .all<ComplaintRow>()
  ).results;
}

export async function getAllComplaints(db: D1Database): Promise<ComplaintRow[]> {
  return (
    await db
      .prepare(
        `SELECT c.*, o.order_number, u.full_name AS user_name, u.email AS user_email, u.role AS user_role
         FROM complaints c LEFT JOIN orders o ON o.id = c.order_id LEFT JOIN users u ON u.id = c.user_id
         ORDER BY CASE c.status WHEN 'open' THEN 0 WHEN 'in_review' THEN 1 ELSE 2 END, c.created_at DESC`,
      )
      .all<ComplaintRow>()
  ).results;
}

export async function getPaymentsForPatient(db: D1Database, userId: string): Promise<PaymentRow[]> {
  return (
    await db
      .prepare(
        `SELECT p.*, o.order_number FROM payments p JOIN orders o ON o.id = p.order_id
         WHERE p.user_id = ? ORDER BY p.created_at DESC`,
      )
      .bind(userId)
      .all<PaymentRow>()
  ).results;
}

export async function getAllPayments(db: D1Database): Promise<PaymentRow[]> {
  return (
    await db
      .prepare(
        `SELECT p.*, o.order_number, u.full_name AS patient_name FROM payments p
         JOIN orders o ON o.id = p.order_id JOIN users u ON u.id = p.user_id ORDER BY p.created_at DESC`,
      )
      .all<PaymentRow>()
  ).results;
}

export async function getSubscriptionsForPatient(db: D1Database, userId: string): Promise<SubscriptionRow[]> {
  return (
    await db.prepare("SELECT * FROM subscriptions WHERE patient_user_id = ? ORDER BY created_at DESC").bind(userId).all<SubscriptionRow>()
  ).results;
}

export async function getAllSubscriptions(db: D1Database): Promise<SubscriptionRow[]> {
  return (
    await db
      .prepare(
        `SELECT s.*, u.full_name AS patient_name FROM subscriptions s JOIN users u ON u.id = s.patient_user_id
         ORDER BY s.created_at DESC`,
      )
      .all<SubscriptionRow>()
  ).results;
}

export async function getActiveSubscription(db: D1Database, patientUserId: string): Promise<SubscriptionRow | null> {
  return db
    .prepare("SELECT * FROM subscriptions WHERE patient_user_id = ? AND status = 'active' ORDER BY end_date DESC LIMIT 1")
    .bind(patientUserId)
    .first<SubscriptionRow>();
}

export async function getPharmacyByUserId(db: D1Database, userId: string): Promise<PharmacyRow | null> {
  return db.prepare("SELECT * FROM pharmacies WHERE user_id = ?").bind(userId).first<PharmacyRow>();
}

export async function getPharmacyById(db: D1Database, id: string): Promise<PharmacyRow | null> {
  return db.prepare("SELECT * FROM pharmacies WHERE id = ?").bind(id).first<PharmacyRow>();
}

export async function getAllPharmacies(db: D1Database): Promise<PharmacyRow[]> {
  return (
    await db
      .prepare(
        `SELECT ph.*, u.full_name AS owner_name, u.email AS owner_email
         FROM pharmacies ph JOIN users u ON u.id = ph.user_id
         ORDER BY CASE ph.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, ph.created_at DESC`,
      )
      .all<PharmacyRow>()
  ).results;
}

export async function getApprovedPharmacies(db: D1Database, limit = 6): Promise<PharmacyRow[]> {
  return (
    await db
      .prepare("SELECT * FROM pharmacies WHERE status = 'approved' ORDER BY created_at LIMIT ?")
      .bind(limit)
      .all<PharmacyRow>()
  ).results;
}

export async function getCustomers(db: D1Database) {
  return (
    await db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.created_at,
                pp.age, pp.city, pp.state, pp.caregiver_code, pp.emergency_contact_name,
                (SELECT COUNT(*) FROM orders o WHERE o.patient_user_id = u.id) AS order_count,
                (SELECT MAX(s.end_date) FROM subscriptions s WHERE s.patient_user_id = u.id AND s.status = 'active') AS active_plan_end
         FROM users u LEFT JOIN patient_profiles pp ON pp.user_id = u.id
         WHERE u.role = 'customer' ORDER BY u.created_at DESC`,
      )
      .all<{
        id: string; full_name: string; email: string; phone: string | null; is_active: number; created_at: string;
        age: number | null; city: string | null; state: string | null; caregiver_code: string | null;
        emergency_contact_name: string | null; order_count: number; active_plan_end: string | null;
      }>()
  ).results;
}

export async function getPatientNames(db: D1Database, ids: string[]) {
  if (ids.length === 0) return [] as { id: string; full_name: string; email: string }[];
  const placeholders = ids.map(() => "?").join(",");
  return (
    await db.prepare(`SELECT id, full_name, email FROM users WHERE id IN (${placeholders})`).bind(...ids).all<{ id: string; full_name: string; email: string }>()
  ).results;
}

export async function getBatchesForOrder(db: D1Database, orderId: string): Promise<MedicineBatchRow[]> {
  return (
    await db.prepare("SELECT * FROM medicine_batches WHERE order_id = ? ORDER BY medicine_name").bind(orderId).all<MedicineBatchRow>()
  ).results;
}

export async function getAllAuditLogs(db: D1Database, limit = 40) {
  return (
    await db
      .prepare(
        `SELECT a.*, u.full_name AS actor_name FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
         ORDER BY a.created_at DESC LIMIT ?`,
      )
      .bind(limit)
      .all<{ id: string; actor_user_id: string | null; action: string; entity_type: string; entity_id: string | null; details: string | null; created_at: string; actor_name: string | null }>()
  ).results;
}

export async function getAdminStats(db: D1Database) {
  const today = todayIST();
  const [customers, pharmacies, pendingPharmacies, orders, activePlans, delivered, pendingVerification, revenue, openComplaints, missedToday] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM pharmacies WHERE status = 'approved'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM pharmacies WHERE status = 'pending'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM orders WHERE payment_status = 'paid'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE status = 'active' AND end_date >= ?").bind(today).first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'delivered'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status = 'prescription_verification_pending'").first<{ c: number }>(),
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE status = 'paid'").first<{ s: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM complaints WHERE status != 'resolved'").first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) AS c FROM daily_packets WHERE status = 'missed'").first<{ c: number }>(),
  ]);
  return {
    customers: Number(customers?.c ?? 0),
    pharmacies: Number(pharmacies?.c ?? 0),
    pendingPharmacies: Number(pendingPharmacies?.c ?? 0),
    orders: Number(orders?.c ?? 0),
    activePlans: Number(activePlans?.c ?? 0),
    delivered: Number(delivered?.c ?? 0),
    pendingVerification: Number(pendingVerification?.c ?? 0),
    revenue: Number(revenue?.s ?? 0),
    openComplaints: Number(openComplaints?.c ?? 0),
    missedToday: Number(missedToday?.c ?? 0),
  };
}

export async function getOrderForPharmacy(db: D1Database, orderId: string, pharmacyId: string): Promise<OrderRow | null> {
  return db.prepare(`${ORDER_SELECT} WHERE o.id = ? AND o.pharmacy_id = ?`).bind(orderId, pharmacyId).first<OrderRow>();
}
