import "server-only";

// Razorpay integration architecture. Demo mode is always used when keys are absent.
// Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET as project secrets to enable live checkout.

export function razorpayConfigured(env: { RAZORPAY_KEY_ID?: string; RAZORPAY_KEY_SECRET?: string }) {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

export async function createRazorpayOrder(
  env: { RAZORPAY_KEY_ID?: string; RAZORPAY_KEY_SECRET?: string },
  amountInRupees: number,
  receipt: string,
): Promise<{ id: string; amount: number; currency: string } | null> {
  if (!razorpayConfigured(env)) return null;
  const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: Math.round(amountInRupees * 100),
      currency: "INR",
      receipt: receipt.slice(0, 40),
      notes: { platform: "MediPack" },
    }),
  });
  if (!response.ok) {
    throw new Error("The payment gateway could not create an order. Please try again.");
  }
  return (await response.json()) as { id: string; amount: number; currency: string };
}

export async function verifyRazorpaySignature(
  env: { RAZORPAY_KEY_SECRET?: string },
  gatewayOrderId: string,
  gatewayPaymentId: string,
  signature: string,
) {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.RAZORPAY_KEY_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${gatewayOrderId}|${gatewayPaymentId}`));
  const expected = Array.from(new Uint8Array(signed))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
