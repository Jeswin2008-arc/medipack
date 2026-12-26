// D1 / SQLite schema used by the live demo. The Supabase PostgreSQL schema lives in supabase/schema.sql.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer','caregiver','pharmacy','admin')),
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS patient_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  age INTEGER,
  contact_number TEXT,
  address_line TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  caregiver_code TEXT NOT NULL UNIQUE,
  accessibility_prefs TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS caregiver_connections (
  id TEXT PRIMARY KEY,
  caregiver_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (caregiver_user_id, patient_user_id)
);

CREATE TABLE IF NOT EXISTS pharmacies (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  licence_number TEXT NOT NULL UNIQUE,
  licence_document_key TEXT,
  licence_file_name TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  pincode TEXT,
  contact_phone TEXT,
  contact_email TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  verified_by TEXT REFERENCES users(id),
  verified_at TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS medicines (
  id TEXT PRIMARY KEY,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  strength TEXT NOT NULL,
  dose_quantity INTEGER NOT NULL CHECK (dose_quantity > 0),
  morning INTEGER NOT NULL DEFAULT 0,
  afternoon INTEGER NOT NULL DEFAULT 0,
  night INTEGER NOT NULL DEFAULT 0,
  exact_time TEXT NOT NULL,
  food_relation TEXT NOT NULL CHECK (food_relation IN ('before','after')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  doctor_name TEXT NOT NULL,
  special_instructions TEXT,
  prescription_id TEXT REFERENCES prescriptions(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS medicine_schedules (
  id TEXT PRIMARY KEY,
  medicine_id TEXT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('morning','afternoon','night')),
  exact_time TEXT NOT NULL,
  dose_quantity INTEGER NOT NULL CHECK (dose_quantity > 0),
  food_relation TEXT NOT NULL CHECK (food_relation IN ('before','after')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_days INTEGER NOT NULL CHECK (plan_days IN (30,60,90)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','expired','cancelled')),
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  packaging_fee REAL NOT NULL DEFAULT 0,
  delivery_fee REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pharmacy_id TEXT REFERENCES pharmacies(id) ON DELETE SET NULL,
  subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  prescription_id TEXT REFERENCES prescriptions(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'order_received' CHECK (status IN ('order_received','prescription_verification_pending','prescription_verified','packaging_in_progress','ready_for_dispatch','out_for_delivery','delivered')),
  delivery_address TEXT NOT NULL,
  delivery_city TEXT,
  delivery_state TEXT,
  delivery_pincode TEXT,
  medicine_charges REAL NOT NULL DEFAULT 0,
  packaging_charges REAL NOT NULL DEFAULT 0,
  delivery_charges REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','failed','refunded')),
  invoice_number TEXT,
  packaging_status TEXT,
  delivery_partner_name TEXT,
  delivery_partner_phone TEXT,
  tracking_number TEXT,
  estimated_delivery_date TEXT,
  delivered_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS daily_packets (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  packet_date TEXT NOT NULL,
  day_number INTEGER NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('morning','afternoon','night')),
  packet_number TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  qr_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','taken','missed')),
  taken_at TEXT,
  expiry_date TEXT NOT NULL,
  verified_snapshot INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (order_id, packet_date, slot)
);

CREATE TABLE IF NOT EXISTS packet_items (
  id TEXT PRIMARY KEY,
  packet_id TEXT NOT NULL REFERENCES daily_packets(id) ON DELETE CASCADE,
  medicine_id TEXT,
  medicine_name TEXT NOT NULL,
  strength TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  food_relation TEXT NOT NULL,
  special_instructions TEXT
);

CREATE TABLE IF NOT EXISTS medicine_batches (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  medicine_id TEXT NOT NULL,
  medicine_name TEXT NOT NULL,
  batch_number TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  quantity_available INTEGER NOT NULL DEFAULT 0,
  verified_by TEXT REFERENCES users(id),
  verified_at TEXT,
  UNIQUE (order_id, batch_number)
);

CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  delivery_partner_name TEXT,
  delivery_partner_phone TEXT,
  tracking_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  estimated_delivery_date TEXT,
  delivered_at TEXT,
  proof_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'general',
  is_read INTEGER NOT NULL DEFAULT 0,
  link TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  method TEXT NOT NULL DEFAULT 'demo',
  gateway_order_id TEXT,
  gateway_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed','refunded')),
  invoice_number TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved')),
  admin_response TEXT,
  guest_name TEXT,
  guest_email TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_profiles_user ON patient_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_links_caregiver ON caregiver_connections(caregiver_user_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_links_patient ON caregiver_connections(patient_user_id);
CREATE INDEX IF NOT EXISTS idx_medicines_patient ON medicines(patient_user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_schedules_patient ON medicine_schedules(patient_user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_schedules_medicine ON medicine_schedules(medicine_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON prescriptions(patient_user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_patient ON subscriptions(patient_user_id);
CREATE INDEX IF NOT EXISTS idx_orders_patient ON orders(patient_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_pharmacy ON orders(pharmacy_id, status);
CREATE INDEX IF NOT EXISTS idx_packets_order ON daily_packets(order_id, packet_date);
CREATE INDEX IF NOT EXISTS idx_packets_patient_date ON daily_packets(patient_user_id, packet_date);
CREATE INDEX IF NOT EXISTS idx_packets_token ON daily_packets(qr_token);
CREATE INDEX IF NOT EXISTS idx_packet_items_packet ON packet_items(packet_id);
CREATE INDEX IF NOT EXISTS idx_batches_order ON medicine_batches(order_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_order ON deliveries(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_user ON complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets(token_hash);
`;
