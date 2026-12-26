import "server-only";
import type { D1Database } from "@cloudflare/workers-types";
import { createNotification, getEnv, getSettings, writeAudit } from "./db";
import { getOrderById, getPharmacyByUserId } from "./data";
import { caregiverIdsForPatient, generatePacketsForOrder, notifyCaregivers } from "./packets";
import { createRazorpayOrder, razorpayConfigured, verifyRazorpaySignature } from "./razorpay";
import { SLOT_LABEL, addDays, calculatePricing, dateLabel, pricingFromSettings, todayIST, type Slot } from "./format";
import type { OrderRow, SessionUser } from "./types";

const VALID_PLANS = [30, 60, 90];

interface ActiveSchedule {
  id: string;
  medicine_id: string;
  slot: Slot;
  exact_time: string;
  dose_quantity: number;
  start_date: string;
  end_date: string;
  name: string;
}

async function newOrderNumber(db: D1Database) {
  const year = todayIST().slice(0, 4);
  for (let i = 0; i < 8; i += 1) {
    const candidate = `MP-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await db.prepare("SELECT id FROM orders WHERE order_number = ?").bind(candidate).first();
    if (!exists) return candidate;
  }
  return `MP-${year}-${Date.now().toString().slice(-6)}`;
}

async function newInvoiceNumber(db: D1Database) {
  const year = todayIST().slice(0, 4);
  for (let i = 0; i < 8; i += 1) {
    const candidate = `INV-${year}-${Math.floor(10000 + Math.random() * 90000)}`;
    const exists = await db.prepare("SELECT id FROM orders WHERE invoice_number = ?").bind(candidate).first();
    if (!exists) return candidate;
  }
  return `INV-${year}-${Date.now().toString().slice(-7)}`;
}

export interface CreateOrderInput {
  planDays: number;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  prescriptionId: string;
}

export async function createOrderForPatient(db: D1Database, user: SessionUser, input: CreateOrderInput) {
  if (!VALID_PLANS.includes(Number(input.planDays))) throw new Error("Choose a 30, 60 or 90-day plan.");
  if (!input.addressLine.trim() || !input.city.trim() || !input.state.trim() || !/^\d{6}$/.test(input.pincode.trim())) {
    throw new Error("Enter a complete delivery address with a 6-digit PIN code.");
  }
  if (!input.prescriptionId) throw new Error("Select the prescription that your doctor gave you.");

  const prescription = await db.prepare("SELECT id, status FROM prescriptions WHERE id = ? AND patient_user_id = ?").bind(input.prescriptionId, user.id).first<{ id: string; status: string }>();
  if (!prescription) throw new Error("Prescription not found. Upload a prescription first.");

  const pharmacy = await db.prepare("SELECT id, name, user_id FROM pharmacies WHERE status = 'approved' ORDER BY created_at LIMIT 1").first<{ id: string; name: string; user_id: string }>();
  if (!pharmacy) throw new Error("No verified pharmacy partner is available right now. Please contact support.");

  const startDate = addDays(todayIST(), 2);
  const planDays = Number(input.planDays);
  const endDate = addDays(startDate, planDays - 1);
  const schedules = (
    await db
      .prepare(
        `SELECT ms.id, ms.medicine_id, ms.slot, ms.exact_time, ms.dose_quantity, ms.start_date, ms.end_date, m.name
         FROM medicine_schedules ms JOIN medicines m ON m.id = ms.medicine_id
         WHERE ms.patient_user_id = ? AND ms.is_active = 1 AND m.is_active = 1`,
      )
      .bind(user.id)
      .all<ActiveSchedule>()
  ).results;
  if (schedules.length === 0) throw new Error("Add at least one active medicine before you choose a plan.");

  for (const schedule of schedules) {
    if (schedule.start_date > startDate || schedule.end_date < endDate) {
      throw new Error(`${schedule.name} is not scheduled for the full plan period (${dateLabel(startDate)} to ${dateLabel(endDate)}). Update its start or end date, or pause it, before you continue.`);
    }
  }
  const tabletsPerDay = schedules.reduce((sum, schedule) => sum + Number(schedule.dose_quantity), 0);
  const settings = await getSettings(db);
  const pricing = calculatePricing(planDays, tabletsPerDay, pricingFromSettings(settings));

  const now = new Date().toISOString();
  const orderId = crypto.randomUUID();
  const subscriptionId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const orderNumber = await newOrderNumber(db);
  const invoiceNumber = await newInvoiceNumber(db);
  const estimatedDelivery = addDays(todayIST(), 2);

  await db.batch([
    db
      .prepare("INSERT INTO subscriptions (id, patient_user_id, plan_days, status, start_date, end_date, packaging_fee, delivery_fee, created_at) VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?)")
      .bind(subscriptionId, user.id, planDays, startDate, endDate, pricing.packagingCharges, pricing.deliveryCharges, now),
    db
      .prepare(
        `INSERT INTO orders (id, order_number, patient_user_id, pharmacy_id, subscription_id, prescription_id, status, delivery_address, delivery_city, delivery_state, delivery_pincode,
          medicine_charges, packaging_charges, delivery_charges, total_amount, payment_status, invoice_number, packaging_status, estimated_delivery_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'order_received', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'Waiting for payment', ?, ?, ?)`,
      )
      .bind(
        orderId, orderNumber, user.id, pharmacy.id, subscriptionId, prescription.id,
        input.addressLine.trim(), input.city.trim(), input.state.trim(), input.pincode.trim(),
        pricing.medicineCharges, pricing.packagingCharges, pricing.deliveryCharges, pricing.total,
        invoiceNumber, estimatedDelivery, now, now,
      ),
    db
      .prepare("INSERT INTO payments (id, order_id, user_id, amount, method, status, invoice_number, created_at) VALUES (?, ?, ?, ?, 'demo', 'created', ?, ?)")
      .bind(paymentId, orderId, user.id, pricing.total, invoiceNumber, now),
    db
      .prepare("INSERT INTO deliveries (id, order_id, status, estimated_delivery_date, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?, ?)")
      .bind(crypto.randomUUID(), orderId, estimatedDelivery, now, now),
  ]);

  await writeAudit(db, user.id, "order.created", "order", orderId, `${planDays}-day plan created for ${pharmacy.name}. Total ${pricing.total}.`);
  return { orderId, orderNumber, total: pricing.total, invoiceNumber, planDays };
}

interface PaymentOrder {
  id: string;
  order_number: string;
  patient_user_id: string;
  pharmacy_id: string | null;
  total_amount: number;
  payment_status: string;
  status: string;
  invoice_number: string | null;
  subscription_id: string | null;
  prescription_status?: string | null;
}

export async function startPaymentForOrder(db: D1Database, user: SessionUser, orderId: string) {
  const order = await db.prepare("SELECT id, order_number, patient_user_id, pharmacy_id, total_amount, payment_status, status, invoice_number, subscription_id FROM orders WHERE id = ? AND patient_user_id = ?").bind(orderId, user.id).first<PaymentOrder>();
  if (!order) throw new Error("Order not found.");
  if (order.payment_status === "paid") throw new Error("This order is already paid.");
  if (order.status !== "order_received") throw new Error("This order cannot be paid in its current state.");
  const env = await getEnv();
  const paymentId = crypto.randomUUID();
  const now = new Date().toISOString();

  if (razorpayConfigured(env)) {
    const gateway = await createRazorpayOrder(env, order.total_amount, order.order_number);
    if (!gateway) throw new Error("Payment gateway is not available.");
    await db
      .prepare("INSERT INTO payments (id, order_id, user_id, amount, method, gateway_order_id, status, invoice_number, created_at) VALUES (?, ?, ?, ?, 'razorpay', ?, 'created', ?, ?)")
      .bind(paymentId, order.id, user.id, order.total_amount, gateway.id, order.invoice_number, now)
      .run();
    return {
      mode: "razorpay" as const,
      keyId: env.RAZORPAY_KEY_ID as string,
      gatewayOrderId: gateway.id,
      paymentId,
      amount: Math.round(order.total_amount * 100),
      orderNumber: order.order_number,
      name: user.full_name,
      email: user.email,
    };
  }

  const gatewayOrderId = `demo_order_${paymentId.slice(0, 8)}`;
  await db
    .prepare("INSERT INTO payments (id, order_id, user_id, amount, method, gateway_order_id, status, invoice_number, created_at) VALUES (?, ?, ?, ?, 'demo', ?, 'created', ?, ?)")
    .bind(paymentId, order.id, user.id, order.total_amount, gatewayOrderId, order.invoice_number, now)
    .run();
  return {
    mode: "demo" as const,
    keyId: null,
    gatewayOrderId,
    paymentId,
    amount: Math.round(order.total_amount * 100),
    orderNumber: order.order_number,
    name: user.full_name,
    email: user.email,
  };
}

interface PendingPayment {
  id: string;
  order_id: string;
  user_id: string;
  amount: number;
  method: string;
  gateway_order_id: string | null;
  status: string;
}

export async function confirmPaymentForOrder(
  db: D1Database,
  user: SessionUser,
  input: { orderId: string; paymentId: string; gatewayPaymentId?: string; signature?: string },
) {
  const order = await db
    .prepare(
      `SELECT o.id, o.order_number, o.patient_user_id, o.pharmacy_id, o.total_amount, o.payment_status, o.status, o.invoice_number, o.subscription_id,
              rx.status AS prescription_status
       FROM orders o LEFT JOIN prescriptions rx ON rx.id = o.prescription_id
       WHERE o.id = ? AND o.patient_user_id = ?`,
    )
    .bind(input.orderId, user.id)
    .first<PaymentOrder>();
  if (!order) throw new Error("Order not found.");
  if (order.payment_status === "paid") return { alreadyPaid: true };
  const payment = await db.prepare("SELECT id, order_id, user_id, amount, method, gateway_order_id, status FROM payments WHERE id = ? AND order_id = ? AND user_id = ?").bind(input.paymentId, order.id, user.id).first<PendingPayment>();
  if (!payment) throw new Error("Payment record not found.");
  const env = await getEnv();

  let gatewayPaymentId = input.gatewayPaymentId ?? "";
  if (payment.method === "razorpay") {
    if (!input.signature || !input.gatewayPaymentId || !payment.gateway_order_id) throw new Error("Payment verification details are missing.");
    const valid = await verifyRazorpaySignature(env, payment.gateway_order_id, input.gatewayPaymentId, input.signature);
    if (!valid) throw new Error("Payment signature verification failed. No amount was captured.");
  } else {
    if (payment.method !== "demo") throw new Error("Unsupported payment method.");
    gatewayPaymentId = `demo_pay_${payment.id.slice(0, 8)}`;
  }

  const now = new Date().toISOString();
  const rxAlreadyVerified = order.prescription_status === "verified";
  const nextStatus = rxAlreadyVerified ? "prescription_verified" : "prescription_verification_pending";
  const packagingStatus = rxAlreadyVerified ? "Prescription already verified. Batch entry pending." : "Prescription verification pending";
  const statements = [
    db.prepare("UPDATE payments SET status = 'paid', gateway_payment_id = ?, paid_at = ? WHERE id = ?").bind(gatewayPaymentId, now, payment.id),
    db
      .prepare("UPDATE orders SET payment_status = 'paid', status = ?, packaging_status = ?, updated_at = ? WHERE id = ?")
      .bind(nextStatus, packagingStatus, now, order.id),
  ];
  if (rxAlreadyVerified && order.subscription_id) {
    statements.push(db.prepare("UPDATE subscriptions SET status = 'active' WHERE id = ? AND status = 'pending'").bind(order.subscription_id));
  }
  await db.batch(statements);

  await createNotification(
    db,
    user.id,
    "Payment received",
    rxAlreadyVerified
      ? `We received payment for order ${order.order_number}. Your prescription is already verified, so the pharmacy can start preparing your packets.`
      : `We received payment for order ${order.order_number}. A verified pharmacy partner will check your prescription before any medicine is packed.`,
    "order",
    `/customer/orders`,
  );
  if (order.pharmacy_id) {
    const pharmacy = await db.prepare("SELECT user_id, name FROM pharmacies WHERE id = ?").bind(order.pharmacy_id).first<{ user_id: string; name: string }>();
    if (pharmacy) {
      await createNotification(
        db,
        pharmacy.user_id,
        rxAlreadyVerified ? "New paid order ready for packing" : "New paid order needs prescription verification",
        rxAlreadyVerified
          ? `Order ${order.order_number} for ${user.full_name} is paid. The prescription is already verified, so batch entry and packing can start.`
          : `Order ${order.order_number} for ${user.full_name} is paid and waiting for prescription review.`,
        "order",
        `/pharmacy/orders/${order.id}`,
      );
    }
  }
  await writeAudit(db, user.id, "payment.paid", "order", order.id, `${payment.method} payment confirmed for ${order.order_number}.`);
  return { alreadyPaid: false, prescriptionAlreadyVerified: rxAlreadyVerified, status: nextStatus };
}

export async function verifyPrescriptionForOrder(
  db: D1Database,
  user: SessionUser,
  orderId: string,
  decision: "approve" | "reject",
  reason: string,
) {
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") throw new Error("Only an approved pharmacy partner can verify prescriptions.");
  const order = await db
    .prepare(
      `SELECT o.id, o.order_number, o.patient_user_id, o.prescription_id, o.subscription_id, o.status, o.pharmacy_id, o.payment_status,
              rx.status AS rx_status, s.status AS subscription_status
       FROM orders o LEFT JOIN prescriptions rx ON rx.id = o.prescription_id LEFT JOIN subscriptions s ON s.id = o.subscription_id
       WHERE o.id = ?`,
    )
    .bind(orderId)
    .first<{ id: string; order_number: string; patient_user_id: string; prescription_id: string | null; subscription_id: string | null; status: string; pharmacy_id: string | null; payment_status: string; rx_status: string | null; subscription_status: string | null }>();
  if (!order || order.pharmacy_id !== pharmacy.id) throw new Error("This order is not assigned to your pharmacy.");
  if (order.payment_status !== "paid") throw new Error("The customer has not completed payment for this order.");
  if (!order.prescription_id) throw new Error("This order has no prescription to verify.");
  if (!["prescription_verification_pending", "order_received", "prescription_verified"].includes(order.status)) throw new Error("This order can no longer be verified.");
  const now = new Date().toISOString();

  if (decision === "approve") {
    await db.batch([
      db.prepare("UPDATE prescriptions SET status = 'verified', verified_by = ?, verified_at = ?, rejection_reason = NULL WHERE id = ?").bind(user.id, now, order.prescription_id),
      db.prepare("UPDATE orders SET status = 'prescription_verified', packaging_status = 'Prescription verified. Batch entry pending.', updated_at = ? WHERE id = ?").bind(now, order.id),
      db.prepare("UPDATE subscriptions SET status = 'active' WHERE id = ? AND status = 'pending'").bind(order.subscription_id),
    ]);
    await createNotification(db, order.patient_user_id, "Prescription verified", `A licensed pharmacist verified the prescription for order ${order.order_number}. Packet preparation can start now.`, "order", "/customer/orders");
    await writeAudit(db, user.id, "prescription.verified", "order", order.id, `Prescription verified for ${order.order_number} by ${pharmacy.name}.`);
  } else {
    const cleanReason = reason.trim();
    if (cleanReason.length < 5) throw new Error("Give a short reason so the patient can contact support.");
    await db.batch([
      db.prepare("UPDATE prescriptions SET status = 'rejected', verified_by = ?, verified_at = ?, rejection_reason = ? WHERE id = ?").bind(user.id, now, cleanReason, order.prescription_id),
      db.prepare("UPDATE orders SET packaging_status = 'Prescription needs attention', updated_at = ? WHERE id = ?").bind(now, order.id),
    ]);
    await createNotification(db, order.patient_user_id, "Prescription needs attention", `The pharmacy could not verify the prescription for order ${order.order_number}. Reason: ${cleanReason}. Please contact MediPack support before any medicine is packed.`, "order", "/customer/support");
    await writeAudit(db, user.id, "prescription.rejected", "order", order.id, `Prescription not verified for ${order.order_number}: ${cleanReason}`);
  }
  return { status: decision === "approve" ? "prescription_verified" : "prescription_verification_pending" };
}

export async function addBatchForOrder(
  db: D1Database,
  user: SessionUser,
  orderId: string,
  input: { medicineId: string; batchNumber: string; expiryDate: string; quantity: number },
) {
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") throw new Error("Only an approved pharmacy partner can enter medicine batches.");
  const order = await db
    .prepare(
      `SELECT o.id, o.order_number, o.patient_user_id, o.pharmacy_id, o.status, s.end_date AS plan_end, rx.status AS rx_status
       FROM orders o LEFT JOIN subscriptions s ON s.id = o.subscription_id LEFT JOIN prescriptions rx ON rx.id = o.prescription_id
       WHERE o.id = ?`,
    )
    .bind(orderId)
    .first<{ id: string; order_number: string; patient_user_id: string; pharmacy_id: string | null; status: string; plan_end: string | null; rx_status: string | null }>();
  if (!order || order.pharmacy_id !== pharmacy.id) throw new Error("This order is not assigned to your pharmacy.");
  if (order.rx_status !== "verified") throw new Error("Verify the prescription before you enter batch details.");
  if (!["prescription_verified", "packaging_in_progress"].includes(order.status)) throw new Error("Batches can be added only before dispatch.");
  const medicine = await db.prepare("SELECT id, name, strength FROM medicines WHERE id = ? AND patient_user_id = ? AND is_active = 1").bind(input.medicineId, order.patient_user_id).first<{ id: string; name: string; strength: string }>();
  if (!medicine) throw new Error("Choose one of the patient's active medicines from the verified prescription.");
  const batchNumber = input.batchNumber.trim().toUpperCase();
  if (!batchNumber || batchNumber.length < 3) throw new Error("Enter the batch number printed on the medicine pack.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate)) throw new Error("Enter a valid expiry date.");
  if (!order.plan_end) throw new Error("The plan end date is missing.");
  if (input.expiryDate < order.plan_end) {
    throw new Error(`This batch expires on ${dateLabel(input.expiryDate)}, before the plan ends on ${dateLabel(order.plan_end)}. Do not use this batch. Choose a batch that stays valid for the full plan.`);
  }
  const quantity = Math.floor(Number(input.quantity));
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Enter the stock quantity available for this batch.");
  const duplicate = await db.prepare("SELECT id FROM medicine_batches WHERE order_id = ? AND batch_number = ?").bind(order.id, batchNumber).first();
  if (duplicate) throw new Error("This batch number is already recorded for this order.");

  const now = new Date().toISOString();
  await db
    .prepare("INSERT INTO medicine_batches (id, order_id, medicine_id, medicine_name, batch_number, expiry_date, quantity_available, verified_by, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), order.id, medicine.id, `${medicine.name} ${medicine.strength}`, batchNumber, input.expiryDate, quantity, user.id, now)
    .run();
  await db.prepare("UPDATE orders SET packaging_status = 'Batch details being verified', updated_at = ? WHERE id = ?").bind(now, order.id).run();
  await writeAudit(db, user.id, "batch.added", "order", order.id, `Batch ${batchNumber} added for ${medicine.name}. Expiry ${input.expiryDate}.`);
  return { batchNumber };
}

export async function generatePacketsAction(db: D1Database, user: SessionUser, orderId: string) {
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") throw new Error("Only an approved pharmacy partner can prepare packets.");
  const order = await db.prepare("SELECT id, order_number, patient_user_id, pharmacy_id, status, payment_status FROM orders WHERE id = ?").bind(orderId).first<{ id: string; order_number: string; patient_user_id: string; pharmacy_id: string | null; status: string; payment_status: string }>();
  if (!order || order.pharmacy_id !== pharmacy.id) throw new Error("This order is not assigned to your pharmacy.");
  if (!["prescription_verified", "packaging_in_progress"].includes(order.status)) throw new Error("Verify the prescription first, then generate packets before dispatch.");
  const result = await generatePacketsForOrder(db, orderId);
  const now = new Date().toISOString();
  await db.prepare("UPDATE orders SET packaging_status = ?, updated_at = ? WHERE id = ?").bind(result.created > 0 ? `${result.created} labelled packets generated` : "Packets already generated", now, orderId).run();
  await createNotification(db, order.patient_user_id, "Daily packets are being prepared", `${pharmacy.name} generated ${result.created} new labelled packets for order ${order.order_number}. Each packet has its own QR code.`, "order", "/customer/orders");
  await writeAudit(db, user.id, "packets.generated", "order", orderId, `${result.created} packets generated for ${order.order_number}.`);
  return result;
}

export async function updateFulfilmentStatus(
  db: D1Database,
  user: SessionUser,
  orderId: string,
  input: { status: "ready_for_dispatch" | "out_for_delivery" | "delivered"; deliveryPartnerName?: string; deliveryPartnerPhone?: string; trackingNumber?: string; proofNote?: string },
) {
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") throw new Error("Only an approved pharmacy partner can update order status.");
  const order = await db
    .prepare(
      `SELECT o.id, o.order_number, o.patient_user_id, o.pharmacy_id, o.status, o.delivery_partner_name, o.delivery_partner_phone, o.tracking_number, o.payment_status, o.subscription_id,
              (SELECT COUNT(*) FROM daily_packets dp WHERE dp.order_id = o.id) AS packet_count
       FROM orders o WHERE o.id = ?`,
    )
    .bind(orderId)
    .first<{ id: string; order_number: string; patient_user_id: string; pharmacy_id: string | null; status: string; delivery_partner_name: string | null; delivery_partner_phone: string | null; tracking_number: string | null; payment_status: string; subscription_id: string | null; packet_count: number }>();
  if (!order || order.pharmacy_id !== pharmacy.id) throw new Error("This order is not assigned to your pharmacy.");

  const next = input.status;
  const allowedFrom: Record<string, string[]> = {
    ready_for_dispatch: ["packaging_in_progress"],
    out_for_delivery: ["ready_for_dispatch"],
    delivered: ["out_for_delivery"],
  };
  if (!allowedFrom[next]?.includes(order.status)) {
    throw new Error(`Cannot move this order from "${order.status.replaceAll("_", " ")}" to "${next.replaceAll("_", " ")}". Follow the order steps in sequence.`);
  }
  if (Number(order.packet_count) === 0) throw new Error("Generate and verify the daily packets before dispatch.");

  const partnerName = (input.deliveryPartnerName ?? order.delivery_partner_name ?? "").trim();
  const partnerPhone = (input.deliveryPartnerPhone ?? order.delivery_partner_phone ?? "").trim();
  const tracking = (input.trackingNumber ?? order.tracking_number ?? "").trim().toUpperCase();
  if (next === "out_for_delivery" || next === "delivered") {
    if (!partnerName || !partnerPhone || !tracking) throw new Error("Enter the delivery partner name, phone number and tracking number.");
  }
  const now = new Date().toISOString();

  if (next === "delivered") {
    const delivery = await db.prepare("SELECT id FROM deliveries WHERE order_id = ?").bind(orderId).first<{ id: string }>();
    if (delivery) {
      await db
        .prepare("UPDATE deliveries SET delivery_partner_name = ?, delivery_partner_phone = ?, tracking_number = ?, status = 'delivered', delivered_at = ?, proof_note = ?, updated_at = ? WHERE id = ?")
        .bind(partnerName, partnerPhone, tracking, now, input.proofNote?.trim() || "Delivery confirmed by pharmacy partner.", now, delivery.id)
        .run();
    } else {
      await db
        .prepare("INSERT INTO deliveries (id, order_id, delivery_partner_name, delivery_partner_phone, tracking_number, status, delivered_at, proof_note, updated_at) VALUES (?, ?, ?, ?, ?, 'delivered', ?, ?, ?)")
        .bind(crypto.randomUUID(), orderId, partnerName, partnerPhone, tracking, now, input.proofNote?.trim() || "Delivery confirmed by pharmacy partner.", now)
        .run();
    }
  } else {
    await db
      .prepare("UPDATE deliveries SET delivery_partner_name = ?, delivery_partner_phone = ?, tracking_number = ?, status = ?, updated_at = ? WHERE order_id = ?")
      .bind(partnerName || null, partnerPhone || null, tracking || null, next, now, orderId)
      .run();
  }

  await db
    .prepare(
      `UPDATE orders SET status = ?, delivery_partner_name = ?, delivery_partner_phone = ?, tracking_number = ?,
        packaging_status = CASE WHEN ? = 'ready_for_dispatch' THEN 'Packets labelled, sealed and ready' ELSE packaging_status END,
        delivered_at = CASE WHEN ? = 'delivered' THEN ? ELSE delivered_at END, updated_at = ? WHERE id = ?`,
    )
    .bind(next, partnerName || null, partnerPhone || null, tracking || null, next, next, now, now, orderId)
    .run();

  if (next === "delivered" && order.subscription_id) {
    await db.prepare("UPDATE subscriptions SET status = 'active' WHERE id = ? AND status = 'pending'").bind(order.subscription_id).run();
  }

  const titles: Record<string, string> = {
    ready_for_dispatch: "Order ready for dispatch",
    out_for_delivery: "Order is out for delivery",
    delivered: "Order delivered",
  };
  const messages: Record<string, string> = {
    ready_for_dispatch: `Order ${order.order_number} is packed, labelled and ready for dispatch.`,
    out_for_delivery: `Order ${order.order_number} is out for delivery${tracking ? ` (tracking ${tracking})` : ""}. Delivery partner: ${partnerName}${partnerPhone ? `, ${partnerPhone}` : ""}.`,
    delivered: `Order ${order.order_number} was delivered. Follow your prescription and confirm each dose in MediPack after you take it.`,
  };
  await createNotification(db, order.patient_user_id, titles[next], messages[next], "order", next === "delivered" ? "/customer/packets" : "/customer/deliveries");
  if (next === "delivered") {
    await notifyCaregivers(db, order.patient_user_id, "Medicine delivery confirmed", `Order ${order.order_number} was delivered. Daily packets now have QR labels and expiry details.`, "/caregiver");
  }
  await writeAudit(db, user.id, `order.${next}`, "order", orderId, `Order ${order.order_number} moved to ${next}.`);
  return { status: next };
}

export async function reorderForPatient(db: D1Database, user: SessionUser, orderId: string) {
  const order = await db.prepare("SELECT id, plan_days, delivery_address, delivery_city, delivery_state, delivery_pincode, prescription_id, subscription_id FROM orders WHERE id = ? AND patient_user_id = ?").bind(orderId, user.id).first<OrderRow>();
  if (!order) throw new Error("Order not found.");
  const subscription = order.subscription_id ? await db.prepare("SELECT plan_days FROM subscriptions WHERE id = ?").bind(order.subscription_id).first<{ plan_days: number }>() : null;
  return createOrderForPatient(db, user, {
    planDays: subscription?.plan_days ?? 30,
    addressLine: order.delivery_address,
    city: order.delivery_city ?? "",
    state: order.delivery_state ?? "",
    pincode: order.delivery_pincode ?? "",
    prescriptionId: order.prescription_id ?? "",
  });
}

export async function confirmPacketForPatient(db: D1Database, user: SessionUser, packetId: string) {
  const packet = await db
    .prepare(
      `SELECT dp.id, dp.slot, dp.packet_date, dp.status, dp.patient_user_id, o.status AS order_status, u.full_name AS patient_name
       FROM daily_packets dp JOIN orders o ON o.id = dp.order_id JOIN users u ON u.id = dp.patient_user_id
       WHERE dp.id = ?`,
    )
    .bind(packetId)
    .first<{ id: string; slot: Slot; packet_date: string; status: string; patient_user_id: string; order_status: string; patient_name: string }>();
  if (!packet || packet.patient_user_id !== user.id) throw new Error("Packet not found.");
  if (packet.order_status !== "delivered") throw new Error("You can confirm a dose only after the order is delivered.");
  if (packet.status === "taken") return { alreadyTaken: true };
  const wasMissed = packet.status === "missed";
  await db.prepare("UPDATE daily_packets SET status = 'taken', taken_at = ? WHERE id = ? AND status != 'taken'").bind(new Date().toISOString(), packet.id).run();
  await writeAudit(db, user.id, wasMissed ? "packet.confirmed_late" : "packet.confirmed", "packet", packet.id, `${packet.patient_name} confirmed the ${SLOT_LABEL[packet.slot]} packet for ${packet.packet_date}.`);
  await notifyCaregivers(db, user.id, `${packet.patient_name} confirmed a dose`, `${packet.patient_name} confirmed the ${SLOT_LABEL[packet.slot].toLowerCase()} packet for ${dateLabel(packet.packet_date)}${wasMissed ? " (marked late, with no extra dose)" : ""}.`, "/caregiver");
  return { alreadyTaken: false };
}

export async function getCaregiverNotificationsForPatient(db: D1Database, patientUserId: string) {
  return caregiverIdsForPatient(db, patientUserId);
}

export async function getOrderForPdf(db: D1Database, orderId: string) {
  return getOrderById(db, orderId);
}
