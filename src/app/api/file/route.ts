import { NextResponse } from "next/server";
import { getDb, getFiles } from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";

async function canAccessFile(key: string, userId: string, role: string) {
  const db = await getDb();
  if (role === "admin") return true;

  if (key.startsWith("prescriptions/") || key.startsWith("demo/prescription")) {
    const rx = await db.prepare("SELECT id, patient_user_id FROM prescriptions WHERE file_key = ?").bind(key).first<{ id: string; patient_user_id: string }>();
    if (!rx) return false;
    if (rx.patient_user_id === userId) return true;
    if (role === "caregiver") {
      const link = await db.prepare("SELECT id FROM caregiver_connections WHERE caregiver_user_id = ? AND patient_user_id = ? AND status = 'active'").bind(userId, rx.patient_user_id).first();
      return Boolean(link);
    }
    if (role === "pharmacy") {
      const pharmacy = await db.prepare("SELECT id, status FROM pharmacies WHERE user_id = ?").bind(userId).first<{ id: string; status: string }>();
      if (!pharmacy) return false;
      const order = await db.prepare("SELECT id FROM orders WHERE pharmacy_id = ? AND prescription_id = ? LIMIT 1").bind(pharmacy.id, rx.id).first();
      return Boolean(order);
    }
    return false;
  }

  if (key.startsWith("licences/") || key.includes("licence")) {
    const pharmacy = await db.prepare("SELECT user_id FROM pharmacies WHERE licence_document_key = ?").bind(key).first<{ user_id: string }>();
    return Boolean(pharmacy && pharmacy.user_id === userId);
  }
  return false;
}

export async function GET(request: Request) {
  try {
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!key) return NextResponse.json({ ok: false, error: "Missing file key." }, { status: 400 });
    const db = await getDb();
    const user = await authenticateRequest(db, request);
    if (!user) return NextResponse.json({ ok: false, error: "Please log in to view this file." }, { status: 401 });
    const allowed = await canAccessFile(key, user.id, user.role);
    if (!allowed) return NextResponse.json({ ok: false, error: "You do not have access to this file." }, { status: 403 });
    const r2 = await getFiles();
    const object = await r2.get(key);
    if (!object) return NextResponse.json({ ok: false, error: "File not found." }, { status: 404 });
    const headers = new Headers();
    headers.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Disposition", `inline; filename="${encodeURIComponent(key.split("/").pop() ?? "file")}"`);
    return new Response(object.body as unknown as ReadableStream, { status: 200, headers });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not load the file." }, { status: 500 });
  }
}
