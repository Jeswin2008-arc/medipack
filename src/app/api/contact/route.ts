import { NextResponse } from "next/server";
import type { D1Database } from "@cloudflare/workers-types";
import { getDb } from "@/lib/db";
import { getRequestOrigin, isSameOrigin } from "@/lib/auth";
import { validateEmail } from "@/lib/format";

async function saveContact(db: D1Database, input: { name: string; email: string; subject: string; message: string }) {
  const { name, email, subject, message } = input;
  if (name.length < 2) throw new Error("Enter your name.");
  if (!validateEmail(email)) throw new Error("Enter a valid email address.");
  if (subject.length < 3) throw new Error("Enter a short subject.");
  if (message.length < 10) throw new Error("Tell us how we can help in at least 10 characters.");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare("INSERT INTO complaints (id, subject, message, status, guest_name, guest_email, created_at, updated_at) VALUES (?, ?, ?, 'open', ?, ?, ?, ?)")
    .bind(id, subject, message, name, email, now, now)
    .run();
  const admins = (await db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all<{ id: string }>()).results;
  for (const admin of admins) {
    await db
      .prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'support', 0, ?)")
      .bind(crypto.randomUUID(), admin.id, "New contact message", `${name} (${email}): ${subject}`, "/admin/complaints")
      .run();
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false, error: "Request origin is not allowed." }, { status: 403 });
  const contentType = request.headers.get("content-type") ?? "";
  const isForm = contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data");
  try {
    const db = await getDb();
    let input: { name: string; email: string; subject: string; message: string };
    if (isForm) {
      const form = await request.formData();
      input = {
        name: String(form.get("name") ?? "").trim(),
        email: String(form.get("email") ?? "").trim().toLowerCase(),
        subject: String(form.get("subject") ?? "").trim(),
        message: String(form.get("message") ?? "").trim(),
      };
      await saveContact(db, input);
      return NextResponse.redirect(new URL("/?contact=ok#contact", getRequestOrigin(request)), 303);
    }
    const body = (await request.json()) as Record<string, unknown>;
    input = {
      name: typeof body.name === "string" ? body.name.trim() : "",
      email: typeof body.email === "string" ? body.email.trim().toLowerCase() : "",
      subject: typeof body.subject === "string" ? body.subject.trim() : "",
      message: typeof body.message === "string" ? body.message.trim() : "",
    };
    await saveContact(db, input);
    return NextResponse.json({ ok: true, data: { message: "Thank you. Our support team received your message and will reply by email." } });
  } catch (error) {
    if (isForm) return NextResponse.redirect(new URL("/?contact=error#contact", getRequestOrigin(request)), 303);
    const message = error instanceof Error ? error.message : "Could not send your message. Please try again.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
