import "server-only";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { createNotification, getSettings, writeAudit } from "./db";
import {
  addBatchForOrder,
  confirmPacketForPatient,
  confirmPaymentForOrder,
  createOrderForPatient,
  generatePacketsAction,
  reorderForPatient,
  startPaymentForOrder,
  updateFulfilmentStatus,
  verifyPrescriptionForOrder,
} from "./orders";
import { getPharmacyByUserId } from "./data";
import { SLOTS, SLOT_DEFAULT_TIME, validateEmail, type Slot } from "./format";
import type { SessionUser } from "./types";

type Payload = Record<string, unknown>;

function str(payload: Payload, key: string, fallback = "") {
  const value = payload[key];
  return typeof value === "string" ? value.trim() : fallback;
}

function num(payload: Payload, key: string, fallback = 0) {
  const value = Number(payload[key]);
  return Number.isFinite(value) ? value : fallback;
}

function requireCustomer(user: SessionUser) {
  if (user.role !== "customer") throw new Error("Only a patient account can use this feature.");
}

function requireRole(user: SessionUser, role: SessionUser["role"]) {
  if (user.role !== role) throw new Error("You do not have permission to do this.");
}

function requireDate(value: string, label: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} must be a valid date.`);
  return value;
}

interface MedicineInput {
  name: string;
  strength: string;
  doseQuantity: number;
  slots: Partial<Record<Slot, string>>;
  foodRelation: "before" | "after";
  startDate: string;
  endDate: string;
  doctorName: string;
  specialInstructions: string;
  prescriptionId: string;
}

function parseMedicineInput(payload: Payload): MedicineInput {
  const name = str(payload, "name");
  const strength = str(payload, "strength");
  const doseQuantity = Math.floor(num(payload, "doseQuantity"));
  const rawSlots = (payload.slots ?? {}) as Record<string, unknown>;
  const slots: Partial<Record<Slot, string>> = {};
  for (const slot of SLOTS) {
    const time = rawSlots[slot];
    if (typeof time === "string" && time.trim() !== "") {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Enter a valid time for the ${slot} dose.`);
      slots[slot] = time;
    }
  }
  const foodRelation = str(payload, "foodRelation") === "before" ? "before" : "after";
  const startDate = str(payload, "startDate");
  const endDate = str(payload, "endDate");
  const doctorName = str(payload, "doctorName");
  const prescriptionId = str(payload, "prescriptionId");
  if (name.length < 2) throw new Error("Enter the medicine name as it appears on the prescription.");
  if (strength.length < 1) throw new Error("Enter the medicine strength (for example, 500 mg).");
  if (!Number.isFinite(doseQuantity) || doseQuantity < 1 || doseQuantity > 20) throw new Error("Tablets per dose must be between 1 and 20.");
  if (Object.keys(slots).length === 0) throw new Error("Choose at least one time: morning, afternoon or night.");
  requireDate(startDate, "Start date");
  requireDate(endDate, "End date");
  if (endDate < startDate) throw new Error("End date cannot be before the start date.");
  if (doctorName.length < 2) throw new Error("Enter the prescribing doctor's name.");
  return { name, strength, doseQuantity, slots, foodRelation, startDate, endDate, doctorName, specialInstructions: str(payload, "specialInstructions"), prescriptionId };
}

function medicineStatements(db: D1Database, medicineId: string, patientUserId: string, input: MedicineInput) {
  const activeSlots = SLOTS.filter((slot) => input.slots[slot]);
  const firstSlot = activeSlots[0];
  const statements = [
    db
      .prepare(
        `INSERT INTO medicines (id, patient_user_id, name, strength, dose_quantity, morning, afternoon, night, exact_time, food_relation, start_date, end_date, doctor_name, special_instructions, prescription_id, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .bind(
        medicineId, patientUserId, input.name, input.strength, input.doseQuantity,
        input.slots.morning ? 1 : 0, input.slots.afternoon ? 1 : 0, input.slots.night ? 1 : 0,
        input.slots[firstSlot] ?? SLOT_DEFAULT_TIME[firstSlot], input.foodRelation, input.startDate, input.endDate,
        input.doctorName, input.specialInstructions || null, input.prescriptionId || null, new Date().toISOString(),
      ),
  ];
  for (const slot of activeSlots) {
    statements.push(
      db
        .prepare("INSERT INTO medicine_schedules (id, medicine_id, patient_user_id, slot, exact_time, dose_quantity, food_relation, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)")
        .bind(crypto.randomUUID(), medicineId, patientUserId, slot, input.slots[slot] as string, input.doseQuantity, input.foodRelation, input.startDate, input.endDate),
    );
  }
  return statements;
}

export async function handleAction(db: D1Database, user: SessionUser, action: string, payload: Payload): Promise<unknown> {
  switch (action) {
    case "profile.update": {
      const fullName = str(payload, "fullName");
      const phone = str(payload, "phone");
      if (fullName.length < 2) throw new Error("Enter your full name.");
      await db.prepare("UPDATE users SET full_name = ?, phone = ? WHERE id = ?").bind(fullName, phone || null, user.id).run();
      if (user.role === "customer") {
        const age = Math.floor(num(payload, "age"));
        if (age && (age < 1 || age > 120)) throw new Error("Enter an age between 1 and 120.");
        const pincode = str(payload, "pincode");
        if (pincode && !/^\d{6}$/.test(pincode)) throw new Error("Enter a valid 6-digit PIN code.");
        const accessibility = (payload.accessibilityPrefs ?? {}) as Record<string, unknown>;
        const prefs = JSON.stringify({ largeText: Boolean(accessibility.largeText), highContrast: Boolean(accessibility.highContrast) });
        const now = new Date().toISOString();
        const code = `CARE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
        await db
          .prepare(
            `INSERT INTO patient_profiles (id, user_id, age, contact_number, address_line, city, state, pincode, emergency_contact_name, emergency_contact_phone, caregiver_code, accessibility_prefs, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(user_id) DO UPDATE SET age = excluded.age, contact_number = excluded.contact_number, address_line = excluded.address_line,
               city = excluded.city, state = excluded.state, pincode = excluded.pincode, emergency_contact_name = excluded.emergency_contact_name,
               emergency_contact_phone = excluded.emergency_contact_phone, accessibility_prefs = excluded.accessibility_prefs, updated_at = excluded.updated_at`,
          )
          .bind(
            crypto.randomUUID(), user.id, age || null, str(payload, "contactNumber") || phone || null, str(payload, "addressLine") || null,
            str(payload, "city") || null, str(payload, "state") || null, pincode || null, str(payload, "emergencyContactName") || null,
            str(payload, "emergencyContactPhone") || null, code, prefs, now, now,
          )
          .run();
      }
      return { message: "Profile saved." };
    }

    case "medicine.create": {
      requireCustomer(user);
      const input = parseMedicineInput(payload);
      if (input.prescriptionId) {
        const rx = await db.prepare("SELECT id FROM prescriptions WHERE id = ? AND patient_user_id = ?").bind(input.prescriptionId, user.id).first();
        if (!rx) throw new Error("The selected prescription was not found in your account.");
      }
      const medicineId = crypto.randomUUID();
      await db.batch(medicineStatements(db, medicineId, user.id, input));
      await writeAudit(db, user.id, "medicine.created", "medicine", medicineId, `${input.name} ${input.strength} added for ${user.id}.`);
      return { medicineId, message: "Medicine added. Packets will follow these timings after a pharmacy verifies and packs your order." };
    }

    case "medicine.update": {
      requireCustomer(user);
      const medicineId = str(payload, "id");
      const existing = await db.prepare("SELECT id FROM medicines WHERE id = ? AND patient_user_id = ?").bind(medicineId, user.id).first();
      if (!existing) throw new Error("Medicine not found.");
      const input = parseMedicineInput(payload);
      if (input.prescriptionId) {
        const rx = await db.prepare("SELECT id FROM prescriptions WHERE id = ? AND patient_user_id = ?").bind(input.prescriptionId, user.id).first();
        if (!rx) throw new Error("The selected prescription was not found in your account.");
      }
      const activeSlots = SLOTS.filter((slot) => input.slots[slot]);
      const firstSlot = activeSlots[0];
      const statements = [
        db
          .prepare(
            `UPDATE medicines SET name = ?, strength = ?, dose_quantity = ?, morning = ?, afternoon = ?, night = ?, exact_time = ?, food_relation = ?,
              start_date = ?, end_date = ?, doctor_name = ?, special_instructions = ?, prescription_id = ? WHERE id = ? AND patient_user_id = ?`,
          )
          .bind(
            input.name, input.strength, input.doseQuantity, input.slots.morning ? 1 : 0, input.slots.afternoon ? 1 : 0, input.slots.night ? 1 : 0,
            input.slots[firstSlot] ?? SLOT_DEFAULT_TIME[firstSlot], input.foodRelation, input.startDate, input.endDate, input.doctorName,
            input.specialInstructions || null, input.prescriptionId || null, medicineId, user.id,
          ),
        db.prepare("DELETE FROM medicine_schedules WHERE medicine_id = ? AND patient_user_id = ?").bind(medicineId, user.id),
      ];
      for (const slot of activeSlots) {
        statements.push(
          db
            .prepare("INSERT INTO medicine_schedules (id, medicine_id, patient_user_id, slot, exact_time, dose_quantity, food_relation, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)")
            .bind(crypto.randomUUID(), medicineId, user.id, slot, input.slots[slot] as string, input.doseQuantity, input.foodRelation, input.startDate, input.endDate),
        );
      }
      await db.batch(statements);
      await writeAudit(db, user.id, "medicine.updated", "medicine", medicineId, `Medicine details updated for ${input.name}.`);
      return { message: "Medicine updated. New packets will use these timings." };
    }

    case "medicine.toggle": {
      requireCustomer(user);
      const medicineId = str(payload, "id");
      const isActive = payload.isActive ? 1 : 0;
      const existing = await db.prepare("SELECT id FROM medicines WHERE id = ? AND patient_user_id = ?").bind(medicineId, user.id).first();
      if (!existing) throw new Error("Medicine not found.");
      await db.batch([
        db.prepare("UPDATE medicines SET is_active = ? WHERE id = ? AND patient_user_id = ?").bind(isActive, medicineId, user.id),
        db.prepare("UPDATE medicine_schedules SET is_active = ? WHERE medicine_id = ? AND patient_user_id = ?").bind(isActive, medicineId, user.id),
      ]);
      return { message: isActive ? "Medicine resumed." : "Medicine paused. It will not be included in new packets." };
    }

    case "prescription.create": {
      requireCustomer(user);
      const fileKey = str(payload, "fileKey");
      const fileName = str(payload, "fileName");
      const fileType = str(payload, "fileType");
      if (!fileKey.startsWith(`prescriptions/${user.id}/`)) throw new Error("Invalid prescription file.");
      if (!fileName) throw new Error("Missing prescription file name.");
      const id = crypto.randomUUID();
      await db
        .prepare("INSERT INTO prescriptions (id, patient_user_id, file_key, file_name, file_type, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)")
        .bind(id, user.id, fileKey, fileName.slice(0, 120), fileType, str(payload, "notes") || null, new Date().toISOString())
        .run();
      return { prescriptionId: id, message: "Prescription uploaded." };
    }

    case "order.create": {
      requireCustomer(user);
      const result = await createOrderForPatient(db, user, {
        planDays: num(payload, "planDays"),
        addressLine: str(payload, "addressLine"),
        city: str(payload, "city"),
        state: str(payload, "state"),
        pincode: str(payload, "pincode"),
        prescriptionId: str(payload, "prescriptionId"),
      });
      return result;
    }

    case "order.reorder": {
      requireCustomer(user);
      return reorderForPatient(db, user, str(payload, "orderId"));
    }

    case "payment.start": {
      requireCustomer(user);
      return startPaymentForOrder(db, user, str(payload, "orderId"));
    }

    case "payment.confirm": {
      requireCustomer(user);
      return confirmPaymentForOrder(db, user, {
        orderId: str(payload, "orderId"),
        paymentId: str(payload, "paymentId"),
        gatewayPaymentId: str(payload, "gatewayPaymentId") || undefined,
        signature: str(payload, "signature") || undefined,
      });
    }

    case "packet.confirm": {
      requireCustomer(user);
      return confirmPacketForPatient(db, user, str(payload, "packetId"));
    }

    case "caregiver.link": {
      if (user.role !== "caregiver") throw new Error("Only a caregiver account can link to a patient.");
      const code = str(payload, "code").toUpperCase();
      if (!code) throw new Error("Enter the caregiver code shown on the patient's profile.");
      const patient = await db.prepare("SELECT pp.user_id, u.full_name FROM patient_profiles pp JOIN users u ON u.id = pp.user_id WHERE UPPER(pp.caregiver_code) = ?").bind(code).first<{ user_id: string; full_name: string }>();
      if (!patient) throw new Error("No patient was found for this caregiver code. Ask the patient to check the code in Profile & Caregiver.");
      if (patient.user_id === user.id) throw new Error("You cannot link your own account as a caregiver.");
      const existing = await db.prepare("SELECT id, status FROM caregiver_connections WHERE caregiver_user_id = ? AND patient_user_id = ?").bind(user.id, patient.user_id).first<{ id: string; status: string }>();
      if (existing) {
        if (existing.status === "active") throw new Error("This patient is already linked to your account.");
        await db.prepare("UPDATE caregiver_connections SET status = 'active' WHERE id = ?").bind(existing.id).run();
      } else {
        await db.prepare("INSERT INTO caregiver_connections (id, caregiver_user_id, patient_user_id, status, created_at) VALUES (?, ?, ?, 'active', ?)").bind(crypto.randomUUID(), user.id, patient.user_id, new Date().toISOString()).run();
      }
      await createNotification(db, patient.user_id, "Caregiver linked", `${user.full_name} is now linked as your caregiver. They can see your medicine schedule, packets and missed-dose alerts.`, "caregiver", "/customer/profile");
      await writeAudit(db, user.id, "caregiver.linked", "patient", patient.user_id, `${user.full_name} linked to ${patient.full_name}.`);
      return { message: `${patient.full_name} is now linked to your account.`, patientName: patient.full_name };
    }

    case "caregiver.unlink": {
      if (user.role !== "caregiver" && user.role !== "customer") throw new Error("You do not have permission to do this.");
      const connectionId = str(payload, "connectionId");
      const connection =
        user.role === "caregiver"
          ? await db.prepare("SELECT id, caregiver_user_id, patient_user_id FROM caregiver_connections WHERE id = ? AND caregiver_user_id = ?").bind(connectionId, user.id).first<{ id: string; caregiver_user_id: string; patient_user_id: string }>()
          : await db.prepare("SELECT id, caregiver_user_id, patient_user_id FROM caregiver_connections WHERE id = ? AND patient_user_id = ?").bind(connectionId, user.id).first<{ id: string; caregiver_user_id: string; patient_user_id: string }>();
      if (!connection) throw new Error("Caregiver link not found.");
      await db.prepare("DELETE FROM caregiver_connections WHERE id = ?").bind(connectionId).run();
      if (user.role === "caregiver") {
        await createNotification(db, connection.patient_user_id, "Caregiver access removed", `${user.full_name} is no longer linked to your account as a caregiver.`, "caregiver", "/customer/profile");
      } else {
        await createNotification(db, connection.caregiver_user_id, "Caregiver access removed", `${user.full_name} removed your caregiver access. You will no longer see their medicines or alerts.`, "caregiver", "/caregiver");
      }
      await writeAudit(db, user.id, "caregiver.unlinked", "connection", connectionId, user.role === "caregiver" ? `${user.full_name} removed caregiver access.` : `${user.full_name} removed a caregiver link.`);
      return { message: user.role === "caregiver" ? "Linked patient removed from your account." : "Caregiver access removed." };
    }

    case "notification.read": {
      if (payload.all) {
        await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").bind(user.id).run();
      } else {
        await db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").bind(str(payload, "id"), user.id).run();
      }
      return { message: "Notifications updated." };
    }

    case "complaint.create": {
      const subject = str(payload, "subject");
      const message = str(payload, "message");
      const orderId = str(payload, "orderId");
      if (subject.length < 3) throw new Error("Enter a short subject.");
      if (message.length < 10) throw new Error("Tell us what happened in at least 10 characters.");
      if (orderId) {
        const order = await db.prepare("SELECT id FROM orders WHERE id = ? AND patient_user_id = ?").bind(orderId, user.id).first();
        if (!order) throw new Error("Order not found.");
      }
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await db
        .prepare("INSERT INTO complaints (id, user_id, order_id, subject, message, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)")
        .bind(id, user.id, orderId || null, subject, message, now, now)
        .run();
      const admins = (await db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all<{ id: string }>()).results;
      for (const admin of admins) {
        await createNotification(db, admin.id, "New customer complaint", `${user.full_name} submitted: ${subject}`, "support", "/admin/complaints");
      }
      return { message: "Your message was sent to the MediPack support team. We will reply here." };
    }

    case "pharmacy.verifyPrescription": {
      requireRole(user, "pharmacy");
      return verifyPrescriptionForOrder(db, user, str(payload, "orderId"), payload.decision === "reject" ? "reject" : "approve", str(payload, "reason"));
    }

    case "pharmacy.addBatch": {
      requireRole(user, "pharmacy");
      return addBatchForOrder(db, user, str(payload, "orderId"), {
        medicineId: str(payload, "medicineId"),
        batchNumber: str(payload, "batchNumber"),
        expiryDate: str(payload, "expiryDate"),
        quantity: num(payload, "quantity"),
      });
    }

    case "pharmacy.generatePackets": {
      requireRole(user, "pharmacy");
      return generatePacketsAction(db, user, str(payload, "orderId"));
    }

    case "pharmacy.updateStatus": {
      requireRole(user, "pharmacy");
      const status = str(payload, "status");
      if (!["ready_for_dispatch", "out_for_delivery", "delivered"].includes(status)) throw new Error("Invalid order status.");
      return updateFulfilmentStatus(db, user, str(payload, "orderId"), {
        status: status as "ready_for_dispatch" | "out_for_delivery" | "delivered",
        deliveryPartnerName: str(payload, "deliveryPartnerName"),
        deliveryPartnerPhone: str(payload, "deliveryPartnerPhone"),
        trackingNumber: str(payload, "trackingNumber"),
        proofNote: str(payload, "proofNote"),
      });
    }

    case "pharmacy.updateProfile": {
      requireRole(user, "pharmacy");
      const pharmacy = await getPharmacyByUserId(db, user.id);
      if (!pharmacy) throw new Error("Pharmacy profile not found.");
      const name = str(payload, "name");
      const licenceNumber = str(payload, "licenceNumber").toUpperCase();
      if (name.length < 2) throw new Error("Enter the pharmacy name.");
      if (licenceNumber.length < 4) throw new Error("Enter the pharmacy licence number.");
      if (payload.licenceDocumentKey) {
        const key = str(payload, "licenceDocumentKey");
        if (!key.startsWith(`licences/${user.id}/`)) throw new Error("Invalid licence document.");
      }
      const duplicate = await db.prepare("SELECT id FROM pharmacies WHERE UPPER(licence_number) = ? AND id != ?").bind(licenceNumber, pharmacy.id).first();
      if (duplicate) throw new Error("Another pharmacy already uses this licence number.");
      const newKey = str(payload, "licenceDocumentKey") || pharmacy.licence_document_key;
      const newFileName = str(payload, "licenceFileName") || pharmacy.licence_file_name;
      if (!newKey) throw new Error("Upload a copy of your pharmacy licence.");
      const licenceChanged = licenceNumber !== pharmacy.licence_number || Boolean(payload.licenceDocumentKey);
      const nextStatus = licenceChanged ? "pending" : pharmacy.status;
      const now = new Date().toISOString();
      await db
        .prepare(
          `UPDATE pharmacies SET name = ?, licence_number = ?, licence_document_key = ?, licence_file_name = ?, address = ?, city = ?, state = ?, pincode = ?,
            contact_phone = ?, contact_email = ?, status = ?, rejection_reason = ? WHERE id = ?`,
        )
        .bind(name, licenceNumber, newKey, newFileName, str(payload, "address") || null, str(payload, "city") || null, str(payload, "state") || null, str(payload, "pincode") || null, str(payload, "contactPhone") || null, user.email, nextStatus, licenceChanged ? null : pharmacy.rejection_reason, pharmacy.id)
        .run();
      await db.prepare("UPDATE users SET full_name = ?, phone = ? WHERE id = ?").bind(str(payload, "ownerName") || user.full_name, str(payload, "contactPhone") || user.phone, user.id).run();
      if (licenceChanged) {
        const admins = (await db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all<{ id: string }>()).results;
        for (const admin of admins) {
          await createNotification(db, admin.id, "Pharmacy licence updated", `${name} updated its licence details and needs approval again.`, "support", "/admin/pharmacies");
        }
        await writeAudit(db, user.id, "pharmacy.licence_updated", "pharmacy", pharmacy.id, `${name} updated licence details. Status reset to pending.`);
      }
      return { message: licenceChanged ? "Pharmacy details saved. Your licence is pending admin approval again." : "Pharmacy details saved.", status: nextStatus };
    }

    case "admin.setPharmacyStatus": {
      requireRole(user, "admin");
      const pharmacyId = str(payload, "pharmacyId");
      const status = str(payload, "status");
      if (!["approved", "rejected"].includes(status)) throw new Error("Choose approved or rejected.");
      const pharmacy = await db.prepare("SELECT id, user_id, name, licence_number, status FROM pharmacies WHERE id = ?").bind(pharmacyId).first<{ id: string; user_id: string; name: string; licence_number: string; status: string }>();
      if (!pharmacy) throw new Error("Pharmacy not found.");
      const reason = str(payload, "reason");
      if (status === "rejected" && reason.length < 4) throw new Error("Give a short reason for rejecting the pharmacy.");
      if (status === "approved" && !pharmacy.licence_number) throw new Error("This pharmacy has no licence number.");
      await db.prepare("UPDATE pharmacies SET status = ?, rejection_reason = ? WHERE id = ?").bind(status, status === "rejected" ? reason : null, pharmacyId).run();
      await createNotification(
        db,
        pharmacy.user_id,
        status === "approved" ? "Pharmacy approved" : "Pharmacy licence needs changes",
        status === "approved"
          ? `${pharmacy.name} is approved to receive MediPack orders. Open your dashboard to review orders.`
          : `Your pharmacy registration was not approved. Reason: ${reason}. Update your licence details and resubmit.`,
        "order",
        "/pharmacy",
      );
      await writeAudit(db, user.id, status === "approved" ? "pharmacy.approved" : "pharmacy.rejected", "pharmacy", pharmacyId, status === "approved" ? `${pharmacy.name} approved.` : `${pharmacy.name} rejected: ${reason}`);
      return { message: status === "approved" ? `${pharmacy.name} approved.` : `${pharmacy.name} rejected.` };
    }

    case "admin.updateSetting": {
      requireRole(user, "admin");
      const key = str(payload, "key");
      const value = str(payload, "value");
      const numericKeys = ["packaging_fee_per_30_days", "delivery_fee", "free_delivery_from_days", "tablet_rate", "refill_reminder_days"];
      const textKeys = ["support_phone", "support_email", "support_hours"];
      if (![...numericKeys, ...textKeys].includes(key)) throw new Error("This setting cannot be changed.");
      if (numericKeys.includes(key)) {
        const n = Number(value);
        if (!Number.isFinite(n) || n < 0) throw new Error("Enter a valid number that is zero or more.");
      }
      if (key === "support_email" && !validateEmail(value)) throw new Error("Enter a valid support email address.");
      if (!value) throw new Error("Setting value cannot be empty.");
      await db.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value).run();
      await writeAudit(db, user.id, "setting.updated", "setting", key, `${key} changed to ${value}.`);
      return { message: "Setting saved.", settings: await getSettings(db) };
    }

    case "admin.updateComplaint": {
      requireRole(user, "admin");
      const id = str(payload, "id");
      const status = str(payload, "status");
      const response = str(payload, "response");
      if (!["open", "in_review", "resolved"].includes(status)) throw new Error("Invalid complaint status.");
      const complaint = await db.prepare("SELECT id, user_id, subject FROM complaints WHERE id = ?").bind(id).first<{ id: string; user_id: string | null; subject: string }>();
      if (!complaint) throw new Error("Complaint not found.");
      if (status === "resolved" && !response) throw new Error("Write a short reply before you resolve the complaint.");
      const now = new Date().toISOString();
      await db.prepare("UPDATE complaints SET status = ?, admin_response = ?, updated_at = ? WHERE id = ?").bind(status, response || null, now, id).run();
      if (complaint.user_id && response) {
        await createNotification(db, complaint.user_id, status === "resolved" ? "Support replied to your complaint" : "Support is reviewing your complaint", `About "${complaint.subject}": ${response}`, "support", "/customer/support");
      }
      await writeAudit(db, user.id, "complaint.updated", "complaint", id, `Complaint marked ${status}.`);
      return { message: "Complaint updated." };
    }

    case "admin.toggleUser": {
      requireRole(user, "admin");
      const userId = str(payload, "userId");
      const isActive = payload.isActive ? 1 : 0;
      const target = await db.prepare("SELECT id, role, full_name FROM users WHERE id = ?").bind(userId).first<{ id: string; role: string; full_name: string }>();
      if (!target) throw new Error("User not found.");
      if (target.role === "admin") throw new Error("Admin accounts cannot be disabled here.");
      await db.prepare("UPDATE users SET is_active = ? WHERE id = ?").bind(isActive, userId).run();
      if (!isActive) await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
      await writeAudit(db, user.id, isActive ? "user.enabled" : "user.disabled", "user", userId, `${target.full_name} was ${isActive ? "enabled" : "disabled"}.`);
      return { message: `${target.full_name} was ${isActive ? "enabled" : "disabled"}.` };
    }

    default:
      throw new Error("Unknown action.");
  }
}
