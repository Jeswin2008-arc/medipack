export type Slot = "morning" | "afternoon" | "night";

export const SLOTS: Slot[] = ["morning", "afternoon", "night"];

export const SLOT_LABEL: Record<Slot, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  night: "Night",
};

export const SLOT_ICON: Record<Slot, string> = {
  morning: "☀️",
  afternoon: "🌤️",
  night: "🌙",
};

export const SLOT_DEFAULT_TIME: Record<Slot, string> = {
  morning: "08:00",
  afternoon: "14:00",
  night: "21:00",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  order_received: "Order received",
  prescription_verification_pending: "Prescription verification pending",
  prescription_verified: "Prescription verified",
  packaging_in_progress: "Packaging in progress",
  ready_for_dispatch: "Ready for dispatch",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

export const ORDER_STATUS_TONE: Record<string, string> = {
  order_received: "bg-slate-100 text-slate-700",
  prescription_verification_pending: "bg-amber-100 text-amber-800",
  prescription_verified: "bg-sky-100 text-sky-800",
  packaging_in_progress: "bg-indigo-100 text-indigo-800",
  ready_for_dispatch: "bg-violet-100 text-violet-800",
  out_for_delivery: "bg-blue-100 text-blue-800",
  delivered: "bg-emerald-100 text-emerald-800",
};

export const PACKET_STATUS_TONE: Record<string, string> = {
  pending: "bg-sky-100 text-sky-800",
  taken: "bg-emerald-100 text-emerald-800",
  missed: "bg-rose-100 text-rose-800",
};

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function istParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

export function todayIST() {
  return istParts().date;
}

export function nowTimeIST(date = new Date()) {
  return istParts(date).time;
}

export function addDays(dateStr: string, days: number) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromDate: string, toDate: string) {
  const a = Date.parse(`${fromDate}T00:00:00Z`);
  const b = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function dateLabel(dateStr?: string | null) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function longDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function shortDayDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function timeLabel(time?: string | null) {
  if (!time) return "—";
  const [h, m] = time.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return time;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function dateTimeLabel(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function inr(amount: number | string | null | undefined) {
  const n = Number(amount ?? 0);
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function slotFromTime(time: string): Slot {
  const hour = Number(time.slice(0, 2));
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "night";
}

export function isBeforeOrEqualDateTime(dateA: string, timeA: string, dateB: string, timeB: string) {
  if (dateA !== dateB) return dateA < dateB;
  return timeA <= timeB;
}

export function packetStatusLabel(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function safeMissedDoseMessage(patientName: string, slot?: string, date?: string) {
  const when = slot ? `${slot} dose` : "dose";
  const on = date ? ` on ${dateLabel(date)}` : "";
  return `We could not find a confirmation for ${patientName}'s ${when}${on}. Do not take an extra dose. Follow the prescription or contact a healthcare professional if you are unsure.`;
}

export function prescriptionLabel(status: string) {
  if (status === "verified") return "Verified";
  if (status === "rejected") return "Needs attention";
  return "Pending review";
}

export function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validatePassword(password: string) {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function planLabel(days: number) {
  return `${days}-day plan`;
}

export interface PricingInput {
  tabletRate: number;
  packagingFeePer30Days: number;
  deliveryFee: number;
  freeDeliveryFromDays: number;
}

export interface PricingBreakdown {
  tabletCount: number;
  medicineCharges: number;
  packagingCharges: number;
  deliveryCharges: number;
  total: number;
}

export function pricingFromSettings(settings: {
  tablet_rate: string;
  packaging_fee_per_30_days: string;
  delivery_fee: string;
  free_delivery_from_days: string;
}): PricingInput {
  return {
    tabletRate: Number(settings.tablet_rate) || 0,
    packagingFeePer30Days: Number(settings.packaging_fee_per_30_days) || 0,
    deliveryFee: Number(settings.delivery_fee) || 0,
    freeDeliveryFromDays: Number(settings.free_delivery_from_days) || 0,
  };
}

export function calculatePricing(planDays: number, tabletsPerDay: number, input: PricingInput): PricingBreakdown {
  const tabletCount = tabletsPerDay * planDays;
  const medicineCharges = tabletCount * input.tabletRate;
  const packagingCharges = input.packagingFeePer30Days * Math.ceil(planDays / 30);
  const deliveryCharges = planDays >= input.freeDeliveryFromDays ? 0 : input.deliveryFee;
  return {
    tabletCount,
    medicineCharges,
    packagingCharges,
    deliveryCharges,
    total: medicineCharges + packagingCharges + deliveryCharges,
  };
}
