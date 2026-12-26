import "server-only";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { hashPassword, randomId } from "./crypto";
import { addDays, istParts, nowTimeIST, todayIST } from "./format";

function isoAgo(opts: { days?: number; hours?: number; minutes?: number }) {
  const ms = ((opts.days ?? 0) * 24 * 60 + (opts.hours ?? 0) * 60 + (opts.minutes ?? 0)) * 60 * 1000;
  return new Date(Date.now() - ms).toISOString();
}

type Row = Record<string, string | number | null>;

export async function seedDemoData(db: D1Database) {
  const today = todayIST();
  const nowTime = nowTimeIST();
  const stmts: D1PreparedStatement[] = [];
  const add = (table: string, row: Row) => {
    const cols = Object.keys(row);
    stmts.push(
      db
        .prepare(`INSERT OR IGNORE INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
        .bind(...cols.map((c) => row[c])),
    );
  };

  const passwordHash = await hashPassword("Demo@123");

  // Users
  add("users", { id: "u_max", email: "max@medipack.demo", password_hash: passwordHash, full_name: "Max Sharma", role: "customer", phone: "+91 98765 43210", is_active: 1, created_at: isoAgo({ days: 45 }) });
  add("users", { id: "u_aarav", email: "caregiver@medipack.demo", password_hash: passwordHash, full_name: "Aarav Sharma", role: "caregiver", phone: "+91 98765 43211", is_active: 1, created_at: isoAgo({ days: 20 }) });
  add("users", { id: "u_priya", email: "priya@medipack.demo", password_hash: passwordHash, full_name: "Priya Mehta", role: "customer", phone: "+91 98111 22334", is_active: 1, created_at: isoAgo({ days: 5 }) });
  add("users", { id: "u_pharm1", email: "pharmacy@medipack.demo", password_hash: passwordHash, full_name: "Rakesh Nair", role: "pharmacy", phone: "+91 22 4567 8900", is_active: 1, created_at: isoAgo({ days: 60 }) });
  add("users", { id: "u_pharm2", email: "careplus@medipack.demo", password_hash: passwordHash, full_name: "Neha Kulkarni", role: "pharmacy", phone: "+91 22 4455 6677", is_active: 1, created_at: isoAgo({ days: 2 }) });
  add("users", { id: "u_admin", email: "admin@medipack.demo", password_hash: passwordHash, full_name: "Platform Admin", role: "admin", phone: "+91 80 4000 1000", is_active: 1, created_at: isoAgo({ days: 90 }) });

  // Patient profiles
  add("patient_profiles", {
    id: "pp_max", user_id: "u_max", age: 72, contact_number: "+91 98765 43210",
    address_line: "12, Rose Garden Apartments, Andheri East", city: "Mumbai", state: "Maharashtra", pincode: "400069",
    emergency_contact_name: "Aarav Sharma", emergency_contact_phone: "+91 98765 43211", caregiver_code: "MAX-CARE-2026",
    accessibility_prefs: JSON.stringify({ largeText: false, highContrast: false }), created_at: isoAgo({ days: 45 }), updated_at: isoAgo({ days: 45 }),
  });
  add("patient_profiles", {
    id: "pp_priya", user_id: "u_priya", age: 34, contact_number: "+91 98111 22334",
    address_line: "B-204, Green Residency, Powai", city: "Mumbai", state: "Maharashtra", pincode: "400076",
    emergency_contact_name: "Rohan Mehta", emergency_contact_phone: "+91 98222 33445", caregiver_code: "PRIYA-FAM-2026",
    accessibility_prefs: JSON.stringify({ largeText: false, highContrast: false }), created_at: isoAgo({ days: 5 }), updated_at: isoAgo({ days: 5 }),
  });

  // Caregiver connection
  add("caregiver_connections", { id: "cg_1", caregiver_user_id: "u_aarav", patient_user_id: "u_max", status: "active", created_at: isoAgo({ days: 20 }) });

  // Pharmacies
  add("pharmacies", {
    id: "ph_sunrise", user_id: "u_pharm1", name: "Sunrise Pharmacy", licence_number: "MH-RET-2024-11872",
    licence_document_key: "demo/sunrise-licence.svg", licence_file_name: "Sunrise-Pharmacy-Licence.svg",
    address: "Shop 4, Sai Plaza, Kurla West", city: "Mumbai", state: "Maharashtra", pincode: "400070",
    contact_phone: "+91 22 4567 8900", contact_email: "pharmacy@medipack.demo", status: "approved", rejection_reason: null, created_at: isoAgo({ days: 60 }),
  });
  add("pharmacies", {
    id: "ph_careplus", user_id: "u_pharm2", name: "CarePlus Chemists", licence_number: "MH-RET-2026-44109",
    licence_document_key: "demo/careplus-licence.svg", licence_file_name: "CarePlus-Licence.svg",
    address: "21, Lake View Road, Thane West", city: "Thane", state: "Maharashtra", pincode: "400601",
    contact_phone: "+91 22 4455 6677", contact_email: "careplus@medipack.demo", status: "pending", rejection_reason: null, created_at: isoAgo({ days: 2 }),
  });

  // Prescriptions
  add("prescriptions", { id: "rx_max", patient_user_id: "u_max", file_key: "demo/prescription-max.svg", file_name: "Dr-Maya-Rao-Prescription.svg", file_type: "image/svg+xml", notes: "Prescription for 90 days. Verified by pharmacist.", status: "verified", verified_by: "u_pharm1", verified_at: isoAgo({ days: 26 }), rejection_reason: null, created_at: isoAgo({ days: 30 }) });
  add("prescriptions", { id: "rx_priya", patient_user_id: "u_priya", file_key: "demo/prescription-priya.svg", file_name: "Dr-Kunal-Shah-Prescription.svg", file_type: "image/svg+xml", notes: "Prescription uploaded with first order.", status: "pending", verified_by: null, verified_at: null, rejection_reason: null, created_at: isoAgo({ hours: 3 }) });

  // Medicines for Max
  const medStart = addDays(today, -30);
  const medEnd = addDays(today, 100);
  add("medicines", { id: "m1", patient_user_id: "u_max", name: "Telmisartan", strength: "40 mg", dose_quantity: 1, morning: 1, afternoon: 0, night: 0, exact_time: "08:00", food_relation: "before", start_date: medStart, end_date: medEnd, doctor_name: "Dr. Meera Iyer", special_instructions: "Take with a glass of water.", prescription_id: "rx_max", is_active: 1, created_at: isoAgo({ days: 18 }) });
  add("medicines", { id: "m2", patient_user_id: "u_max", name: "Metformin", strength: "500 mg", dose_quantity: 1, morning: 1, afternoon: 0, night: 1, exact_time: "08:00", food_relation: "after", start_date: medStart, end_date: medEnd, doctor_name: "Dr. Meera Iyer", special_instructions: "Swallow whole. Do not crush.", prescription_id: "rx_max", is_active: 1, created_at: isoAgo({ days: 18 }) });
  add("medicines", { id: "m3", patient_user_id: "u_max", name: "Calcium + Vitamin D3", strength: "500 mg", dose_quantity: 2, morning: 0, afternoon: 1, night: 0, exact_time: "14:00", food_relation: "after", start_date: medStart, end_date: medEnd, doctor_name: "Dr. Meera Iyer", special_instructions: "Take after lunch with water.", prescription_id: "rx_max", is_active: 1, created_at: isoAgo({ days: 18 }) });
  add("medicines", { id: "m4", patient_user_id: "u_max", name: "Atorvastatin", strength: "10 mg", dose_quantity: 1, morning: 0, afternoon: 0, night: 1, exact_time: "21:00", food_relation: "after", start_date: medStart, end_date: medEnd, doctor_name: "Dr. Meera Iyer", special_instructions: "Take at bedtime.", prescription_id: "rx_max", is_active: 1, created_at: isoAgo({ days: 18 }) });

  const scheduleRows: Row[] = [
    { id: "ms1", medicine_id: "m1", patient_user_id: "u_max", slot: "morning", exact_time: "08:00", dose_quantity: 1, food_relation: "before", start_date: medStart, end_date: medEnd, is_active: 1 },
    { id: "ms2", medicine_id: "m2", patient_user_id: "u_max", slot: "morning", exact_time: "08:00", dose_quantity: 1, food_relation: "after", start_date: medStart, end_date: medEnd, is_active: 1 },
    { id: "ms3", medicine_id: "m2", patient_user_id: "u_max", slot: "night", exact_time: "21:00", dose_quantity: 1, food_relation: "after", start_date: medStart, end_date: medEnd, is_active: 1 },
    { id: "ms4", medicine_id: "m3", patient_user_id: "u_max", slot: "afternoon", exact_time: "14:00", dose_quantity: 2, food_relation: "after", start_date: medStart, end_date: medEnd, is_active: 1 },
    { id: "ms5", medicine_id: "m4", patient_user_id: "u_max", slot: "night", exact_time: "21:00", dose_quantity: 1, food_relation: "after", start_date: medStart, end_date: medEnd, is_active: 1 },
  ];
  scheduleRows.forEach((row) => add("medicine_schedules", row));

  // Medicines for Priya
  const priyaStart = addDays(today, -5);
  const priyaEnd = addDays(today, 80);
  add("medicines", { id: "m5", patient_user_id: "u_priya", name: "Amlodipine", strength: "5 mg", dose_quantity: 1, morning: 1, afternoon: 0, night: 0, exact_time: "08:00", food_relation: "after", start_date: priyaStart, end_date: priyaEnd, doctor_name: "Dr. Kunal Shah", special_instructions: "Take after breakfast.", prescription_id: "rx_priya", is_active: 1, created_at: isoAgo({ days: 5 }) });
  add("medicines", { id: "m6", patient_user_id: "u_priya", name: "Levothyroxine", strength: "50 mcg", dose_quantity: 1, morning: 1, afternoon: 0, night: 0, exact_time: "07:30", food_relation: "before", start_date: priyaStart, end_date: priyaEnd, doctor_name: "Dr. Kunal Shah", special_instructions: "Take on an empty stomach, 30 minutes before breakfast.", prescription_id: "rx_priya", is_active: 1, created_at: isoAgo({ days: 5 }) });
  add("medicines", { id: "m7", patient_user_id: "u_priya", name: "Pantoprazole", strength: "40 mg", dose_quantity: 1, morning: 1, afternoon: 0, night: 0, exact_time: "07:30", food_relation: "before", start_date: priyaStart, end_date: priyaEnd, doctor_name: "Dr. Kunal Shah", special_instructions: "Take before breakfast.", prescription_id: "rx_priya", is_active: 1, created_at: isoAgo({ days: 5 }) });
  [
    { id: "ms6", medicine_id: "m5", patient_user_id: "u_priya", slot: "morning", exact_time: "08:00", dose_quantity: 1, food_relation: "after", start_date: priyaStart, end_date: priyaEnd, is_active: 1 },
    { id: "ms7", medicine_id: "m6", patient_user_id: "u_priya", slot: "morning", exact_time: "07:30", dose_quantity: 1, food_relation: "before", start_date: priyaStart, end_date: priyaEnd, is_active: 1 },
    { id: "ms8", medicine_id: "m7", patient_user_id: "u_priya", slot: "morning", exact_time: "07:30", dose_quantity: 1, food_relation: "before", start_date: priyaStart, end_date: priyaEnd, is_active: 1 },
  ].forEach((row) => add("medicine_schedules", row));

  // Subscriptions
  add("subscriptions", { id: "sub_hist", patient_user_id: "u_max", plan_days: 30, status: "expired", start_date: addDays(today, -30), end_date: addDays(today, -1), packaging_fee: 49, delivery_fee: 40, created_at: isoAgo({ days: 31 }) });
  add("subscriptions", { id: "sub_active", patient_user_id: "u_max", plan_days: 30, status: "active", start_date: addDays(today, -25), end_date: addDays(today, 4), packaging_fee: 49, delivery_fee: 40, created_at: isoAgo({ days: 26 }) });
  add("subscriptions", { id: "sub_priya", patient_user_id: "u_priya", plan_days: 60, status: "pending", start_date: addDays(today, 2), end_date: addDays(today, 61), packaging_fee: 98, delivery_fee: 0, created_at: isoAgo({ hours: 3 }) });

  // Orders
  add("orders", {
    id: "ord_hist", order_number: "MP-2026-0912", patient_user_id: "u_max", pharmacy_id: "ph_sunrise", subscription_id: "sub_hist", prescription_id: "rx_max",
    status: "delivered", delivery_address: "12, Rose Garden Apartments, Andheri East", delivery_city: "Mumbai", delivery_state: "Maharashtra", delivery_pincode: "400069",
    medicine_charges: 540, packaging_charges: 49, delivery_charges: 40, total_amount: 629, payment_status: "paid", invoice_number: "INV-2026-0912",
    packaging_status: "Packets labelled and sealed", delivery_partner_name: "Ravi Kumar", delivery_partner_phone: "+91 90000 11122", tracking_number: "MPTRK0912",
    estimated_delivery_date: addDays(today, -30), delivered_at: isoAgo({ days: 30 }), notes: null, created_at: isoAgo({ days: 31 }), updated_at: isoAgo({ days: 30 }),
  });
  add("orders", {
    id: "ord_active", order_number: "MP-2026-1018", patient_user_id: "u_max", pharmacy_id: "ph_sunrise", subscription_id: "sub_active", prescription_id: "rx_max",
    status: "delivered", delivery_address: "12, Rose Garden Apartments, Andheri East", delivery_city: "Mumbai", delivery_state: "Maharashtra", delivery_pincode: "400069",
    medicine_charges: 540, packaging_charges: 49, delivery_charges: 40, total_amount: 629, payment_status: "paid", invoice_number: "INV-2026-1018",
    packaging_status: "Packets labelled and sealed", delivery_partner_name: "Ravi Kumar", delivery_partner_phone: "+91 90000 11122", tracking_number: "MPTRK1018",
    estimated_delivery_date: addDays(today, -25), delivered_at: isoAgo({ days: 25 }), notes: null, created_at: isoAgo({ days: 26 }), updated_at: isoAgo({ days: 25 }),
  });
  add("orders", {
    id: "ord_priya", order_number: "MP-2026-1021", patient_user_id: "u_priya", pharmacy_id: "ph_sunrise", subscription_id: "sub_priya", prescription_id: "rx_priya",
    status: "prescription_verification_pending", delivery_address: "B-204, Green Residency, Powai", delivery_city: "Mumbai", delivery_state: "Maharashtra", delivery_pincode: "400076",
    medicine_charges: 540, packaging_charges: 98, delivery_charges: 0, total_amount: 638, payment_status: "paid", invoice_number: "INV-2026-1021",
    packaging_status: "Waiting for prescription verification", delivery_partner_name: null, delivery_partner_phone: null, tracking_number: null,
    estimated_delivery_date: addDays(today, 2), delivered_at: null, notes: "First order. Please verify prescription before packing.", created_at: isoAgo({ hours: 3 }), updated_at: isoAgo({ hours: 2 }),
  });

  // Deliveries
  add("deliveries", { id: "del_hist", order_id: "ord_hist", delivery_partner_name: "Ravi Kumar", delivery_partner_phone: "+91 90000 11122", tracking_number: "MPTRK0912", status: "delivered", estimated_delivery_date: addDays(today, -30), delivered_at: isoAgo({ days: 30 }), proof_note: "Handed to patient at the door.", created_at: isoAgo({ days: 30 }), updated_at: isoAgo({ days: 30 }) });
  add("deliveries", { id: "del_active", order_id: "ord_active", delivery_partner_name: "Ravi Kumar", delivery_partner_phone: "+91 90000 11122", tracking_number: "MPTRK1018", status: "delivered", estimated_delivery_date: addDays(today, -25), delivered_at: isoAgo({ days: 25 }), proof_note: "Handed to patient at the door.", created_at: isoAgo({ days: 25 }), updated_at: isoAgo({ days: 25 }) });
  add("deliveries", { id: "del_priya", order_id: "ord_priya", delivery_partner_name: null, delivery_partner_phone: null, tracking_number: null, status: "pending", estimated_delivery_date: addDays(today, 2), delivered_at: null, proof_note: null, created_at: isoAgo({ hours: 3 }), updated_at: isoAgo({ hours: 3 }) });

  // Payments
  add("payments", { id: "pay_hist", order_id: "ord_hist", user_id: "u_max", amount: 629, method: "demo", gateway_order_id: "demo_ord_hist", gateway_payment_id: "demo_pay_hist", status: "paid", invoice_number: "INV-2026-0912", paid_at: isoAgo({ days: 31 }), created_at: isoAgo({ days: 31 }) });
  add("payments", { id: "pay_active", order_id: "ord_active", user_id: "u_max", amount: 629, method: "demo", gateway_order_id: "demo_ord_active", gateway_payment_id: "demo_pay_active", status: "paid", invoice_number: "INV-2026-1018", paid_at: isoAgo({ days: 26 }), created_at: isoAgo({ days: 26 }) });
  add("payments", { id: "pay_priya", order_id: "ord_priya", user_id: "u_priya", amount: 638, method: "demo", gateway_order_id: "demo_ord_priya", gateway_payment_id: "demo_pay_priya", status: "paid", invoice_number: "INV-2026-1021", paid_at: isoAgo({ hours: 3 }), created_at: isoAgo({ hours: 3 }) });

  // Batches (verified by Sunrise Pharmacy). Expiry is well beyond the plan end date.
  const batchExpiry = addDays(today, 300);
  const batches: Row[] = [
    { id: "bat_h1", order_id: "ord_hist", medicine_id: "m1", medicine_name: "Telmisartan 40 mg", batch_number: "TLM2401", expiry_date: batchExpiry, quantity_available: 60, verified_by: "u_pharm1", verified_at: isoAgo({ days: 31 }) },
    { id: "bat_h2", order_id: "ord_hist", medicine_id: "m2", medicine_name: "Metformin 500 mg", batch_number: "MET2402", expiry_date: batchExpiry, quantity_available: 120, verified_by: "u_pharm1", verified_at: isoAgo({ days: 31 }) },
    { id: "bat_h3", order_id: "ord_hist", medicine_id: "m3", medicine_name: "Calcium + Vitamin D3 500 mg", batch_number: "CAL2403", expiry_date: batchExpiry, quantity_available: 120, verified_by: "u_pharm1", verified_at: isoAgo({ days: 31 }) },
    { id: "bat_h4", order_id: "ord_hist", medicine_id: "m4", medicine_name: "Atorvastatin 10 mg", batch_number: "ATR2404", expiry_date: batchExpiry, quantity_available: 60, verified_by: "u_pharm1", verified_at: isoAgo({ days: 31 }) },
    { id: "bat_a1", order_id: "ord_active", medicine_id: "m1", medicine_name: "Telmisartan 40 mg", batch_number: "TLM2501", expiry_date: batchExpiry, quantity_available: 40, verified_by: "u_pharm1", verified_at: isoAgo({ days: 26 }) },
    { id: "bat_a2", order_id: "ord_active", medicine_id: "m2", medicine_name: "Metformin 500 mg", batch_number: "MET2502", expiry_date: batchExpiry, quantity_available: 80, verified_by: "u_pharm1", verified_at: isoAgo({ days: 26 }) },
    { id: "bat_a3", order_id: "ord_active", medicine_id: "m3", medicine_name: "Calcium + Vitamin D3 500 mg", batch_number: "CAL2503", expiry_date: batchExpiry, quantity_available: 80, verified_by: "u_pharm1", verified_at: isoAgo({ days: 26 }) },
    { id: "bat_a4", order_id: "ord_active", medicine_id: "m4", medicine_name: "Atorvastatin 10 mg", batch_number: "ATR2504", expiry_date: batchExpiry, quantity_available: 40, verified_by: "u_pharm1", verified_at: isoAgo({ days: 26 }) },
  ];
  batches.forEach((row) => add("medicine_batches", row));

  // Notifications
  add("notifications", { id: "n_welcome", user_id: "u_max", title: "Welcome to MediPack", message: "Your medicine plan is ready. Confirm each dose after you take it, or ask your caregiver for help.", type: "general", is_read: 1, link: "/customer", created_at: isoAgo({ days: 26 }) });
  add("notifications", { id: "n_refill_max", user_id: "u_max", title: "Refill reminder", message: "Only 5 days remain in your 30-day plan. Reorder from Plans & Orders so your packets arrive on time.", type: "refill", is_read: 0, link: "/customer/orders", created_at: isoAgo({ hours: 2 }) });
  add("notifications", { id: "n_expiry_max", user_id: "u_max", title: "Subscription ending soon", message: "Your current plan ends soon. Open Plans & Orders to renew for 30, 60 or 90 days.", type: "subscription", is_read: 0, link: "/customer/orders", created_at: isoAgo({ hours: 2 }) });
  add("notifications", { id: "n_missed_care", user_id: "u_aarav", title: "Missed dose alert for Max Sharma", message: "We could not find a confirmation for Max Sharma's night dose on the previous day. Do not take an extra dose. Follow the prescription or contact a healthcare professional if you are unsure.", type: "missed", is_read: 0, link: "/caregiver/alerts", created_at: isoAgo({ hours: 8 }) });
  add("notifications", { id: "n_priya_pay", user_id: "u_priya", title: "Order received", message: "We received payment for order MP-2026-1021. Sunrise Pharmacy will verify your prescription next.", type: "order", is_read: 0, link: "/customer/orders", created_at: isoAgo({ hours: 3 }) });
  add("notifications", { id: "n_pharm_new", user_id: "u_pharm1", title: "New order needs prescription verification", message: "Order MP-2026-1021 for Priya Mehta is paid and waiting for prescription review.", type: "order", is_read: 0, link: "/pharmacy/orders/ord_priya", created_at: isoAgo({ hours: 2 }) });
  add("notifications", { id: "n_admin_pending", user_id: "u_admin", title: "Pharmacy approval pending", message: "CarePlus Chemists submitted a new licence for review.", type: "support", is_read: 0, link: "/admin/pharmacies", created_at: isoAgo({ days: 2 }) });

  // Complaints / feedback
  add("complaints", { id: "cmp_1", user_id: "u_max", order_id: "ord_hist", subject: "Delivery arrived later than expected", message: "The delivery arrived in the evening instead of the morning window. The packets were intact.", status: "resolved", admin_response: "Thank you for telling us. We spoke with the delivery partner and added a morning-window check to this route.", guest_name: null, guest_email: null, created_at: isoAgo({ days: 29 }), updated_at: isoAgo({ days: 27 }) });
  add("complaints", { id: "cmp_2", user_id: "u_priya", order_id: "ord_priya", subject: "Please call before delivery", message: "Please ask the delivery partner to call me when they reach the gate.", status: "open", admin_response: null, guest_name: null, guest_email: null, created_at: isoAgo({ hours: 1 }), updated_at: isoAgo({ hours: 1 }) });

  // Settings
  const settings: Row[] = [
    { key: "platform_name", value: "MediPack" },
    { key: "support_phone", value: "+91 1800 123 4567" },
    { key: "support_email", value: "support@medipack.in" },
    { key: "support_hours", value: "Mon–Sat, 8:00 AM – 8:00 PM IST" },
    { key: "packaging_fee_per_30_days", value: "49" },
    { key: "delivery_fee", value: "40" },
    { key: "free_delivery_from_days", value: "60" },
    { key: "tablet_rate", value: "3" },
    { key: "refill_reminder_days", value: "7" },
  ];
  settings.forEach((row) => add("platform_settings", row));

  // Audit logs
  add("audit_logs", { id: "al_1", actor_user_id: "u_admin", action: "pharmacy.approved", entity_type: "pharmacy", entity_id: "ph_sunrise", details: "Licence MH-RET-2024-11872 verified by administrator.", created_at: isoAgo({ days: 60 }) });
  add("audit_logs", { id: "al_2", actor_user_id: "u_pharm1", action: "order.delivered", entity_type: "order", entity_id: "ord_active", details: "Order delivered. 90 daily packets released to patient.", created_at: isoAgo({ days: 25 }) });

  await db.batch(stmts);

  // Packets and packet items are generated with the same code used at runtime.
  const { generatePacketsForOrder } = await import("./packets");
  await generatePacketsForOrder(db, "ord_hist", { system: true });
  await generatePacketsForOrder(db, "ord_active", { system: true });

  // All packets for past plans are marked taken, except one missed night packet for caregiver demo.
  const pastTakenAt = isoAgo({ days: 1 });
  await db.prepare("UPDATE daily_packets SET status='taken', taken_at=? WHERE order_id='ord_hist'").bind(pastTakenAt).run();
  await db.prepare("UPDATE daily_packets SET status='missed', taken_at=NULL WHERE order_id='ord_hist' AND packet_date=? AND slot='night'").bind(addDays(today, -1)).run();

  // Active plan: past days are taken. Today's packets are taken only when their time has passed.
  await db.prepare("UPDATE daily_packets SET status='taken', taken_at=? WHERE order_id='ord_active' AND packet_date < ?").bind(isoAgo({ hours: 2 }), today).run();
  await db.prepare("UPDATE daily_packets SET status='taken', taken_at=? WHERE order_id='ord_active' AND packet_date = ? AND scheduled_time <= ?").bind(new Date().toISOString(), today, nowTime).run();
  await db.prepare("UPDATE daily_packets SET status='pending', taken_at=NULL WHERE order_id='ord_active' AND packet_date = ? AND scheduled_time > ?").bind(today, nowTime).run();

  // Restore final order states after packet generation.
  await db.prepare("UPDATE orders SET status='delivered', packaging_status='Packets labelled and sealed', updated_at=? WHERE id IN ('ord_hist','ord_active')").bind(isoAgo({ days: 25 })).run();
  await db.prepare("UPDATE orders SET status='prescription_verification_pending', packaging_status='Waiting for prescription verification', updated_at=? WHERE id='ord_priya'").bind(isoAgo({ hours: 2 })).run();
  await db.prepare("UPDATE subscriptions SET status='expired' WHERE id='sub_hist'").run();
  await db.prepare("UPDATE subscriptions SET status='active' WHERE id='sub_active'").run();
  await db.prepare("UPDATE subscriptions SET status='pending' WHERE id='sub_priya'").run();
}

const DEMO_SVGS: Record<string, string> = {
  "demo/prescription-max.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1180" viewBox="0 0 900 1180"><rect width="900" height="1180" fill="#fff"/><rect width="900" height="150" fill="#0b2545"/><text x="50" y="72" font-family="Arial" font-size="38" font-weight="700" fill="#fff">Sunrise Multispeciality Clinic</text><text x="50" y="112" font-family="Arial" font-size="22" fill="#bfe3ff">Dr. Meera Iyer, MD (Internal Medicine) · Reg. No. MH-44219</text><text x="50" y="210" font-family="Arial" font-size="28" font-weight="700" fill="#0b2545">Patient: Max Sharma</text><text x="50" y="248" font-family="Arial" font-size="22" fill="#334155">Age: 72 · Date: 18 Nov 2026</text><line x1="50" y1="275" x2="850" y2="275" stroke="#cbd5e1"/><text x="50" y="335" font-family="Arial" font-size="30" font-weight="700" fill="#0b2545">Rx</text><text x="50" y="395" font-family="Arial" font-size="25" fill="#0f172a">1. Telmisartan 40 mg — 1 tablet, morning before food</text><text x="50" y="445" font-family="Arial" font-size="25" fill="#0f172a">2. Metformin 500 mg — 1 tablet, morning and night after food</text><text x="50" y="495" font-family="Arial" font-size="25" fill="#0f172a">3. Calcium + Vitamin D3 500 mg — 2 tablets, afternoon after food</text><text x="50" y="545" font-family="Arial" font-size="25" fill="#0f172a">4. Atorvastatin 10 mg — 1 tablet, night after food</text><text x="50" y="640" font-family="Arial" font-size="22" fill="#334155">Duration: 90 days · Doctor's signature</text><path d="M560 650 C590 610 610 690 640 650 C670 610 690 690 740 640" stroke="#1d4ed8" stroke-width="3" fill="none"/><line x1="50" y1="720" x2="850" y2="720" stroke="#cbd5e1"/><text x="50" y="765" font-family="Arial" font-size="18" fill="#64748b">Demo document for MediPack demonstration. Not a real prescription.</text></svg>`,
  "demo/prescription-priya.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1180" viewBox="0 0 900 1180"><rect width="900" height="1180" fill="#fff"/><rect width="900" height="150" fill="#0b2545"/><text x="50" y="72" font-family="Arial" font-size="38" font-weight="700" fill="#fff">Lakeview Family Clinic</text><text x="50" y="112" font-family="Arial" font-size="22" fill="#bfe3ff">Dr. Kunal Shah, MBBS, MD · Reg. No. MH-51208</text><text x="50" y="210" font-family="Arial" font-size="28" font-weight="700" fill="#0b2545">Patient: Priya Mehta</text><text x="50" y="248" font-family="Arial" font-size="22" fill="#334155">Age: 34 · Date: 18 Nov 2026</text><line x1="50" y1="275" x2="850" y2="275" stroke="#cbd5e1"/><text x="50" y="335" font-family="Arial" font-size="30" font-weight="700" fill="#0b2545">Rx</text><text x="50" y="395" font-family="Arial" font-size="25" fill="#0f172a">1. Levothyroxine 50 mcg — 1 tablet, morning before food</text><text x="50" y="445" font-family="Arial" font-size="25" fill="#0f172a">2. Pantoprazole 40 mg — 1 tablet, morning before food</text><text x="50" y="495" font-family="Arial" font-size="25" fill="#0f172a">3. Amlodipine 5 mg — 1 tablet, morning after food</text><text x="50" y="600" font-family="Arial" font-size="22" fill="#334155">Duration: 60 days · Doctor's signature</text><path d="M560 610 C590 570 610 650 640 610 C670 570 690 650 740 600" stroke="#1d4ed8" stroke-width="3" fill="none"/><line x1="50" y1="680" x2="850" y2="680" stroke="#cbd5e1"/><text x="50" y="725" font-family="Arial" font-size="18" fill="#64748b">Demo document for MediPack demonstration. Not a real prescription.</text></svg>`,
  "demo/sunrise-licence.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#f8fafc"/><rect x="30" y="30" width="940" height="640" rx="18" fill="#fff" stroke="#0b2545" stroke-width="6"/><text x="70" y="125" font-family="Arial" font-size="38" font-weight="700" fill="#0b2545">Maharashtra Food &amp; Drug Administration</text><text x="70" y="175" font-family="Arial" font-size="26" fill="#334155">Retail Sale Licence (Demo Document)</text><line x1="70" y1="205" x2="930" y2="205" stroke="#cbd5e1"/><text x="70" y="275" font-family="Arial" font-size="28" font-weight="700" fill="#0f172a">Sunrise Pharmacy</text><text x="70" y="325" font-family="Arial" font-size="24" fill="#334155">Licence No: MH-RET-2024-11872</text><text x="70" y="375" font-family="Arial" font-size="24" fill="#334155">Address: Shop 4, Sai Plaza, Kurla West, Mumbai 400070</text><text x="70" y="425" font-family="Arial" font-size="24" fill="#334155">Licensed Pharmacist: Rakesh Nair</text><text x="70" y="475" font-family="Arial" font-size="24" fill="#334155">Valid through: 31 December 2029</text><text x="70" y="585" font-family="Arial" font-size="20" fill="#64748b">Demo document for MediPack demonstration. Not a real licence.</text></svg>`,
  "demo/careplus-licence.svg": `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#f8fafc"/><rect x="30" y="30" width="940" height="640" rx="18" fill="#fff" stroke="#0b2545" stroke-width="6"/><text x="70" y="125" font-family="Arial" font-size="38" font-weight="700" fill="#0b2545">Maharashtra Food &amp; Drug Administration</text><text x="70" y="175" font-family="Arial" font-size="26" fill="#334155">Retail Sale Licence (Demo Document)</text><line x1="70" y1="205" x2="930" y2="205" stroke="#cbd5e1"/><text x="70" y="275" font-family="Arial" font-size="28" font-weight="700" fill="#0f172a">CarePlus Chemists</text><text x="70" y="325" font-family="Arial" font-size="24" fill="#334155">Licence No: MH-RET-2026-44109</text><text x="70" y="375" font-family="Arial" font-size="24" fill="#334155">Address: 21, Lake View Road, Thane West, Thane 400601</text><text x="70" y="425" font-family="Arial" font-size="24" fill="#334155">Licensed Pharmacist: Neha Kulkarni</text><text x="70" y="475" font-family="Arial" font-size="24" fill="#334155">Valid through: 31 December 2028</text><text x="70" y="585" font-family="Arial" font-size="20" fill="#64748b">Demo document for MediPack demonstration. Not a real licence.</text></svg>`,
};

export async function seedDemoFiles(files: { put: (key: string, value: string, options?: { httpMetadata?: { contentType?: string } }) => Promise<unknown> }) {
  for (const [key, svg] of Object.entries(DEMO_SVGS)) {
    await files.put(key, svg, { httpMetadata: { contentType: "image/svg+xml" } });
  }
}

export function newSeedId(prefix: string) {
  return randomId(prefix);
}
