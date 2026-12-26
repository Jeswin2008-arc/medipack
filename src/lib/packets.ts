import "server-only";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import {
  SLOTS,
  SLOT_LABEL,
  addDays,
  daysBetween,
  istParts,
  safeMissedDoseMessage,
  todayIST,
  type Slot,
} from "./format";

interface OrderForPackets {
  id: string;
  order_number: string;
  patient_user_id: string;
  subscription_id: string;
  prescription_id: string | null;
  payment_status: string;
}

interface SubscriptionForPackets {
  id: string;
  plan_days: number;
  start_date: string;
  end_date: string;
}

interface ScheduleForPackets {
  id: string;
  medicine_id: string;
  slot: Slot;
  exact_time: string;
  dose_quantity: number;
  food_relation: string;
  start_date: string;
  end_date: string;
  name: string;
  strength: string;
  special_instructions: string | null;
}

export async function generatePacketsForOrder(
  db: D1Database,
  orderId: string,
  options: { system?: boolean } = {},
): Promise<{ created: number; total: number }> {
  const order = await db
    .prepare("SELECT id, order_number, patient_user_id, subscription_id, prescription_id, payment_status FROM orders WHERE id = ?")
    .bind(orderId)
    .first<OrderForPackets>();
  if (!order) throw new Error("Order not found.");
  if (!options.system && order.payment_status !== "paid") throw new Error("Payment is pending. Packets can be prepared only after payment is confirmed.");
  if (!order.subscription_id) throw new Error("This order has no subscription attached.");
  if (!order.prescription_id) throw new Error("No prescription is attached to this order.");

  const prescription = await db.prepare("SELECT status FROM prescriptions WHERE id = ?").bind(order.prescription_id).first<{ status: string }>();
  if (!prescription || prescription.status !== "verified") {
    throw new Error("Prescription verification is mandatory before dispensing. Verify the prescription first.");
  }

  const subscription = await db
    .prepare("SELECT id, plan_days, start_date, end_date FROM subscriptions WHERE id = ?")
    .bind(order.subscription_id)
    .first<SubscriptionForPackets>();
  if (!subscription) throw new Error("Subscription not found.");

  const schedules = (
    await db
      .prepare(
        `SELECT ms.id, ms.medicine_id, ms.slot, ms.exact_time, ms.dose_quantity, ms.food_relation,
                ms.start_date, ms.end_date, m.name, m.strength, m.special_instructions
         FROM medicine_schedules ms
         JOIN medicines m ON m.id = ms.medicine_id
         WHERE ms.patient_user_id = ? AND ms.is_active = 1 AND m.is_active = 1
         ORDER BY CASE ms.slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END, ms.exact_time, m.name`,
      )
      .bind(order.patient_user_id)
      .all<ScheduleForPackets>()
  ).results;

  if (schedules.length === 0) throw new Error("No active medicines found for this patient.");

  // Every plan day must have at least one prescribed medicine, otherwise packets would be incomplete.
  const schedulesForDate = (date: string) => schedules.filter((s) => s.start_date <= date && s.end_date >= date);
  for (let day = 1; day <= subscription.plan_days; day += 1) {
    const date = addDays(subscription.start_date, day - 1);
    if (schedulesForDate(date).length === 0) {
      throw new Error(`The medicine schedule does not cover ${date}. Ask the patient to update medicine start and end dates before packing.`);
    }
  }

  // Every medicine in the plan must have a batch that stays valid through the plan end date.
  if (!options.system) {
    const neededMedicines = new Set<string>();
    for (let day = 1; day <= subscription.plan_days; day += 1) {
      schedulesForDate(addDays(subscription.start_date, day - 1)).forEach((s) => neededMedicines.add(s.medicine_id));
    }
    const batches = (
      await db.prepare("SELECT medicine_id, expiry_date, quantity_available FROM medicine_batches WHERE order_id = ?").bind(orderId).all<{ medicine_id: string; expiry_date: string; quantity_available: number }>()
    ).results;
    const missing: string[] = [];
    for (const medicineId of neededMedicines) {
      const valid = batches.find((b) => b.medicine_id === medicineId && b.expiry_date >= subscription.end_date && b.quantity_available > 0);
      if (!valid) {
        const name = schedules.find((s) => s.medicine_id === medicineId)?.name ?? medicineId;
        missing.push(name);
      }
    }
    if (missing.length > 0) {
      throw new Error(`Add a verified batch with expiry on or after ${subscription.end_date} for: ${missing.join(", ")}.`);
    }
  }

  const existing = new Set(
    (await db.prepare("SELECT packet_date, slot FROM daily_packets WHERE order_id = ?").bind(orderId).all<{ packet_date: string; slot: string }>()).results.map((r) => `${r.packet_date}|${r.slot}`),
  );

  const dayWidth = Math.max(2, String(subscription.plan_days).length);
  const pendingStatements: D1PreparedStatement[] = [];
  let created = 0;
  let total = 0;

  const flush = async () => {
    while (pendingStatements.length > 0) {
      const chunk = pendingStatements.splice(0, 80);
      await db.batch(chunk);
    }
  };

  for (let day = 1; day <= subscription.plan_days; day += 1) {
    const date = addDays(subscription.start_date, day - 1);
    const daySchedules = schedulesForDate(date);
    for (const slot of SLOTS) {
      const items = daySchedules.filter((s) => s.slot === slot);
      if (items.length === 0) continue;
      if (existing.has(`${date}|${slot}`)) continue;

      const packetId = crypto.randomUUID();
      const scheduledTime = items[0].exact_time;
      const packetNumber = `${order.order_number}-D${String(day).padStart(dayWidth, "0")}-${slot.charAt(0).toUpperCase()}`;
      const qrToken = `${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().slice(0, 4)}`;
      pendingStatements.push(
        db
          .prepare(
            `INSERT OR IGNORE INTO daily_packets
             (id, order_id, patient_user_id, packet_date, day_number, slot, packet_number, scheduled_time, qr_token, status, expiry_date, verified_snapshot)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 1)`,
          )
          .bind(packetId, orderId, order.patient_user_id, date, day, slot, packetNumber, scheduledTime, qrToken, subscription.end_date),
      );
      for (const item of items) {
        pendingStatements.push(
          db
            .prepare("INSERT INTO packet_items (id, packet_id, medicine_id, medicine_name, strength, quantity, food_relation, special_instructions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(crypto.randomUUID(), packetId, item.medicine_id, item.name, item.strength, item.dose_quantity, item.food_relation, item.special_instructions),
        );
      }
      total += items.reduce((sum, item) => sum + item.dose_quantity, 0);
      created += 1;
    }
  }

  await flush();

  if (created > 0 || !options.system) {
    await db
      .prepare("UPDATE orders SET status = 'packaging_in_progress', packaging_status = ?, updated_at = ? WHERE id = ? AND status IN ('prescription_verified','packaging_in_progress')")
      .bind(`${created} new packets generated`, new Date().toISOString(), orderId)
      .run();
  }

  return { created, total };
}

export async function runLifecycleJobs(db: D1Database) {
  const now = new Date();
  const current = istParts(now);
  const threshold = istParts(new Date(now.getTime() - 60 * 60 * 1000));
  const today = current.date;

  // Expire finished subscriptions.
  await db.prepare("UPDATE subscriptions SET status = 'expired' WHERE status = 'active' AND end_date < ?").bind(today).run();

  // Mark overdue packets as missed. Only delivered orders can produce missed-dose alerts.
  const due = (
    await db
      .prepare(
        `SELECT p.id, p.slot, p.packet_date, p.patient_user_id, p.order_id, u.full_name AS patient_name
         FROM daily_packets p
         JOIN orders o ON o.id = p.order_id
         JOIN users u ON u.id = p.patient_user_id
         WHERE p.status = 'pending' AND o.status = 'delivered'
           AND (p.packet_date < ? OR (p.packet_date = ? AND p.scheduled_time <= ?))`,
      )
      .bind(current.date, current.date, threshold.time)
      .all<{ id: string; slot: Slot; packet_date: string; patient_user_id: string; order_id: string; patient_name: string }>()
  ).results;

  for (const packet of due) {
    const update = await db.prepare("UPDATE daily_packets SET status = 'missed' WHERE id = ? AND status = 'pending'").bind(packet.id).run();
    if ((update.meta.changes ?? 0) === 0) continue;
    const message = safeMissedDoseMessage(packet.patient_name, SLOT_LABEL[packet.slot].toLowerCase(), packet.packet_date);
    const recipients = [packet.patient_user_id, ...(await caregiverIdsForPatient(db, packet.patient_user_id))];
    for (const userId of recipients) {
      await db
        .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'missed', 0, ?)")
        .bind(crypto.randomUUID(), userId, `Missed dose alert for ${packet.patient_name}`, message, userId === packet.patient_user_id ? "/customer/packets" : "/caregiver/alerts")
        .run();
    }
  }

  // Expiry and refill reminders (no more than one of each type per patient per day).
  const reminderDays = Number((await db.prepare("SELECT value FROM platform_settings WHERE key = 'refill_reminder_days'").first<{ value: string }>())?.value ?? "7");
  const expiring = (
    await db
      .prepare("SELECT s.id, s.patient_user_id, s.plan_days, s.end_date FROM subscriptions s WHERE s.status = 'active' AND s.end_date >= ? AND s.end_date <= ?")
      .bind(today, addDays(today, reminderDays))
      .all<{ id: string; patient_user_id: string; plan_days: number; end_date: string }>()
  ).results;
  for (const sub of expiring) {
    const recent = await db
      .prepare("SELECT id FROM notifications WHERE user_id = ? AND type = 'refill' AND created_at >= datetime('now', '-1 day') LIMIT 1")
      .bind(sub.patient_user_id)
      .first();
    if (recent) continue;
    const left = Math.max(0, daysBetween(today, sub.end_date));
    await db
      .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'refill', 0, ?)")
      .bind(crypto.randomUUID(), sub.patient_user_id, "Refill reminder", `Only ${left + 1} day${left === 0 ? "" : "s"} remain in your ${sub.plan_days}-day plan. Reorder from Plans & Orders so your next packets arrive on time.`, "/customer/orders")
      .run();
  }

  // Subscription expiry reminders for plans ending within two days.
  const ending = (
    await db
      .prepare("SELECT id, patient_user_id, end_date FROM subscriptions WHERE status = 'active' AND end_date >= ? AND end_date <= ?")
      .bind(today, addDays(today, 2))
      .all<{ id: string; patient_user_id: string; end_date: string }>()
  ).results;
  for (const sub of ending) {
    const recent = await db
      .prepare("SELECT id FROM notifications WHERE user_id = ? AND type = 'subscription' AND created_at >= datetime('now', '-1 day') LIMIT 1")
      .bind(sub.patient_user_id)
      .first();
    if (recent) continue;
    await db
      .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'subscription', 0, ?)")
      .bind(crypto.randomUUID(), sub.patient_user_id, "Subscription ending soon", "Your current medicine plan ends soon. Open Plans & Orders to renew for 30, 60 or 90 days.", "/customer/orders")
      .run();
  }

}

export async function caregiverIdsForPatient(db: D1Database, patientUserId: string) {
  const rows = (
    await db
      .prepare("SELECT caregiver_user_id FROM caregiver_connections WHERE patient_user_id = ? AND status = 'active'")
      .bind(patientUserId)
      .all<{ caregiver_user_id: string }>()
  ).results;
  return rows.map((r) => r.caregiver_user_id);
}

export async function notifyCaregivers(db: D1Database, patientUserId: string, title: string, message: string, link = "/caregiver/alerts") {
  const ids = await caregiverIdsForPatient(db, patientUserId);
  for (const userId of ids) {
    await db
      .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'caregiver', 0, ?)")
      .bind(crypto.randomUUID(), userId, title, message, link)
      .run();
  }
}

export function currentPlanStart() {
  return todayIST();
}
