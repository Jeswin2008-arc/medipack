"use client";

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function parse<T>(response: Response): Promise<T> {
  let json: ApiResult<T> | null = null;
  try {
    json = (await response.json()) as ApiResult<T>;
  } catch {
    throw new Error("The server returned an unexpected response. Please try again.");
  }
  if (!response.ok || !json.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json.data as T;
}

export async function apiPost<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, payload }),
  });
  return parse<T>(response);
}

export async function authPost<T = Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, ...payload }),
  });
  return parse<T>(response);
}

export async function uploadFile(kind: "prescription" | "licence", file: File): Promise<{ fileKey: string; fileName: string; fileType: string }> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("file", file);
  const response = await fetch("/api/upload", { method: "POST", body: form, credentials: "same-origin" });
  return parse<{ fileKey: string; fileName: string; fileType: string }>(response);
}

interface PaymentStart {
  mode: "demo" | "razorpay";
  keyId: string | null;
  gatewayOrderId: string;
  paymentId: string;
  amount: number;
  orderNumber: string;
  name: string;
  email: string;
}

interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: (response: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string };
  theme: { color: string };
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
}) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// This single function starts the payment and confirms it. With no gateway keys, it uses a clearly labelled demo payment.
export async function payForOrder(orderId: string): Promise<{ mode: "demo" | "razorpay"; paid: boolean }> {
  const start = await apiPost<PaymentStart>("payment.start", { orderId });
  if (start.mode === "demo") {
    await apiPost("payment.confirm", { orderId, paymentId: start.paymentId, gatewayPaymentId: start.gatewayOrderId });
    return { mode: "demo", paid: true };
  }
  const loaded = await loadRazorpay();
  if (!loaded || !window.Razorpay) {
    throw new Error("The payment gateway script could not load. Check your connection and try again.");
  }
  const Razorpay = window.Razorpay;
  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      key: start.keyId ?? "",
      amount: start.amount,
      currency: "INR",
      name: "MediPack",
      description: `Medicine plan ${start.orderNumber}`,
      order_id: start.gatewayOrderId,
      prefill: { name: start.name, email: start.email },
      theme: { color: "#1f7ae0" },
      handler: (response) => {
        apiPost("payment.confirm", {
          orderId,
          paymentId: start.paymentId,
          gatewayPaymentId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
        })
          .then(() => resolve({ mode: "razorpay", paid: true }))
          .catch((error: unknown) => reject(error instanceof Error ? error : new Error("Payment confirmation failed.")));
      },
      modal: {
        ondismiss: () => reject(new Error("Payment was not completed. Your order is saved and you can pay from Plans & Orders.")),
      },
    });
    checkout.on("payment.failed", (response) => reject(new Error(response.error?.description ?? "Payment failed. Please try again.")));
    checkout.open();
  });
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
