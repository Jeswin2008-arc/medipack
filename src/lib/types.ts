import type { Slot } from "./format";

export type Role = "customer" | "caregiver" | "pharmacy" | "admin";

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
}

export interface PatientProfile {
  id: string;
  user_id: string;
  age: number | null;
  contact_number: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  caregiver_code: string;
  accessibility_prefs: string | null;
  full_name?: string;
  email?: string;
}

export interface ScheduleRow {
  id: string;
  medicine_id: string;
  patient_user_id: string;
  slot: Slot;
  exact_time: string;
  dose_quantity: number;
  food_relation: "before" | "after";
  start_date: string;
  end_date: string;
  is_active: number;
}

export interface MedicineRow {
  id: string;
  patient_user_id: string;
  name: string;
  strength: string;
  dose_quantity: number;
  morning: number;
  afternoon: number;
  night: number;
  exact_time: string;
  food_relation: "before" | "after";
  start_date: string;
  end_date: string;
  doctor_name: string;
  special_instructions: string | null;
  prescription_id: string | null;
  is_active: number;
  created_at: string;
  schedules?: ScheduleRow[];
  prescription_status?: string | null;
  prescription_file_name?: string | null;
  prescription_file_key?: string | null;
}

export interface PrescriptionRow {
  id: string;
  patient_user_id: string;
  file_key: string;
  file_name: string;
  file_type: string;
  notes: string | null;
  status: "pending" | "verified" | "rejected";
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  patient_name?: string;
}

export interface PharmacyRow {
  id: string;
  user_id: string;
  name: string;
  licence_number: string;
  licence_document_key: string | null;
  licence_file_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  created_at: string;
  owner_name?: string;
  owner_email?: string;
}

export interface SubscriptionRow {
  id: string;
  patient_user_id: string;
  plan_days: number;
  status: "pending" | "active" | "expired" | "cancelled";
  start_date: string;
  end_date: string;
  packaging_fee: number;
  delivery_fee: number;
  created_at: string;
  patient_name?: string;
}

export interface OrderRow {
  id: string;
  order_number: string;
  patient_user_id: string;
  pharmacy_id: string | null;
  subscription_id: string | null;
  prescription_id: string | null;
  status: string;
  delivery_address: string;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_pincode: string | null;
  medicine_charges: number;
  packaging_charges: number;
  delivery_charges: number;
  total_amount: number;
  payment_status: string;
  invoice_number: string | null;
  packaging_status: string | null;
  delivery_partner_name: string | null;
  delivery_partner_phone: string | null;
  tracking_number: string | null;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // joined fields used by lists
  patient_name?: string;
  patient_email?: string;
  patient_phone?: string;
  pharmacy_name?: string;
  plan_days?: number;
  plan_start?: string;
  plan_end?: string;
  subscription_status?: string;
  prescription_status?: string | null;
  prescription_file_name?: string | null;
  prescription_file_key?: string | null;
  packet_count?: number;
}

export interface PacketItemRow {
  id: string;
  packet_id: string;
  medicine_id: string | null;
  medicine_name: string;
  strength: string | null;
  quantity: number;
  food_relation: string;
  special_instructions: string | null;
}

export interface DailyPacketRow {
  id: string;
  order_id: string;
  patient_user_id: string;
  packet_date: string;
  day_number: number;
  slot: Slot;
  packet_number: string;
  scheduled_time: string;
  qr_token: string;
  status: "pending" | "taken" | "missed";
  taken_at: string | null;
  expiry_date: string;
  verified_snapshot: number;
  created_at: string;
  patient_name?: string;
  order_number?: string;
  pharmacy_name?: string;
  plan_end?: string;
  items?: PacketItemRow[];
  total_tablets?: number;
}

export interface DeliveryRow {
  id: string;
  order_id: string;
  delivery_partner_name: string | null;
  delivery_partner_phone: string | null;
  tracking_number: string | null;
  status: string;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  proof_note: string | null;
  created_at: string;
  updated_at: string;
  order_number?: string;
  patient_name?: string;
  delivery_city?: string | null;
  total_amount?: number;
  order_status?: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: number;
  link: string | null;
  created_at: string;
}

export interface ComplaintRow {
  id: string;
  user_id: string | null;
  order_id: string | null;
  subject: string;
  message: string;
  status: "open" | "in_review" | "resolved";
  admin_response: string | null;
  guest_name: string | null;
  guest_email: string | null;
  created_at: string;
  updated_at: string;
  user_name?: string;
  user_email?: string;
  user_role?: string;
  order_number?: string | null;
}

export interface PaymentRow {
  id: string;
  order_id: string;
  user_id: string;
  amount: number;
  method: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  status: string;
  invoice_number: string | null;
  paid_at: string | null;
  created_at: string;
  order_number?: string;
  patient_name?: string;
}

export interface MedicineBatchRow {
  id: string;
  order_id: string;
  medicine_id: string;
  medicine_name: string;
  batch_number: string;
  expiry_date: string;
  quantity_available: number;
  verified_by: string | null;
  verified_at: string | null;
}

export interface Settings {
  support_phone: string;
  support_email: string;
  packaging_fee_per_30_days: string;
  delivery_fee: string;
  free_delivery_from_days: string;
  tablet_rate: string;
  platform_name: string;
  support_hours: string;
  refill_reminder_days: string;
  [key: string]: string;
}
