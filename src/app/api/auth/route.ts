import { NextResponse } from "next/server";
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { getDb, writeAudit } from "@/lib/db";
import { createSession, destroySessionFromRequest, getRequestOrigin, isSameOrigin, setSessionCookie, clearSessionCookie } from "@/lib/auth";
import { hashPassword, randomToken, sha256Hex, verifyPassword } from "@/lib/crypto";
import { validateEmail, validatePassword } from "@/lib/format";
import type { Role } from "@/lib/types";

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function ok(data: unknown, status = 200) {
  return NextResponse.json({ ok: true, data }, { status, headers: { "Cache-Control": "no-store" } });
}

function value(body: Record<string, unknown>, key: string) {
  return typeof body[key] === "string" ? (body[key] as string).trim() : "";
}

async function signup(db: D1Database, body: Record<string, unknown>) {
  const email = value(body, "email").toLowerCase();
  const password = value(body, "password");
  const fullName = value(body, "fullName");
  const phone = value(body, "phone");
  const role = value(body, "role") as Role;
  if (!validateEmail(email)) throw new Error("Enter a valid email address.");
  if (!validatePassword(password)) throw new Error("Password must be at least 8 characters and include a letter and a number.");
  if (fullName.length < 2) throw new Error("Enter your full name.");
  if (!["customer", "caregiver", "pharmacy"].includes(role)) throw new Error("Choose a valid account type.");
  const existing = await db.prepare("SELECT id FROM users WHERE LOWER(email) = ?").bind(email).first();
  if (existing) throw new Error("An account with this email already exists. Please log in.");
  if (role === "pharmacy") {
    const pharmacyName = value(body, "pharmacyName");
    const licenceNumber = value(body, "licenceNumber").toUpperCase();
    if (pharmacyName.length < 2) throw new Error("Enter your pharmacy name.");
    if (licenceNumber.length < 4) throw new Error("Enter your pharmacy licence number.");
    const licenceExists = await db.prepare("SELECT id FROM pharmacies WHERE UPPER(licence_number) = ?").bind(licenceNumber).first();
    if (licenceExists) throw new Error("This licence number is already registered.");
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db.prepare("INSERT INTO users (id, email, password_hash, full_name, role, phone, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)").bind(userId, email, passwordHash, fullName, role, phone || null, now),
  ];
  let pharmacyId: string | null = null;
  if (role === "customer") {
    const code = `CARE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    statements.push(
      db
        .prepare("INSERT INTO patient_profiles (id, user_id, contact_number, caregiver_code, accessibility_prefs, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), userId, phone || null, code, JSON.stringify({ largeText: false, highContrast: false }), now, now),
    );
  }
  if (role === "pharmacy") {
    pharmacyId = crypto.randomUUID();
    statements.push(
      db
        .prepare("INSERT INTO pharmacies (id, user_id, name, licence_number, contact_phone, contact_email, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)")
        .bind(pharmacyId, userId, value(body, "pharmacyName"), value(body, "licenceNumber").toUpperCase(), phone || null, email, now),
    );
    const admins = (await db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all<{ id: string }>()).results;
    for (const admin of admins) {
      statements.push(
        db.prepare("INSERT INTO notifications (id, user_id, title, message, type, is_read, link) VALUES (?, ?, ?, ?, 'support', 0, '/admin/pharmacies')").bind(crypto.randomUUID(), admin.id, "New pharmacy registration", `${value(body, "pharmacyName")} registered and needs licence approval.`, "/admin/pharmacies"),
      );
    }
  }
  await db.batch(statements);
  await writeAudit(db, userId, "auth.signup", "user", userId, `New ${role} account created.`);
  return { userId, role, email, fullName };
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("Request origin is not allowed.", 403);
  try {
    const db = await getDb();
    const body = (await request.json()) as Record<string, unknown>;
    const action = value(body, "action");

    if (action === "signup") {
      const account = await signup(db, body);
      const session = await createSession(db, account.userId);
      const response = ok({ message: "Account created.", userId: account.userId, role: account.role });
      setSessionCookie(response, session.token, session.expires, getRequestOrigin(request));
      return response;
    }

    if (action === "login") {
      const email = value(body, "email").toLowerCase();
      const password = value(body, "password");
      const user = await db.prepare("SELECT id, email, password_hash, full_name, role, phone, is_active FROM users WHERE LOWER(email) = ?").bind(email).first<{ id: string; email: string; password_hash: string; full_name: string; role: Role; phone: string | null; is_active: number }>();
      if (!user || !(await verifyPassword(password, user.password_hash))) return fail("Email or password is not correct.", 401);
      if (user.is_active !== 1) return fail("This account is disabled. Please contact support.", 403);
      const session = await createSession(db, user.id);
      await writeAudit(db, user.id, "auth.login", "user", user.id, "User logged in.");
      const response = ok({ message: "Logged in.", user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, phone: user.phone } });
      setSessionCookie(response, session.token, session.expires, getRequestOrigin(request));
      return response;
    }

    if (action === "logout") {
      await destroySessionFromRequest(db, request);
      const response = ok({ message: "Logged out." });
      clearSessionCookie(response, getRequestOrigin(request));
      return response;
    }

    if (action === "forgot") {
      const email = value(body, "email").toLowerCase();
      if (!validateEmail(email)) return fail("Enter a valid email address.");
      const user = await db.prepare("SELECT id FROM users WHERE LOWER(email) = ? AND is_active = 1").bind(email).first<{ id: string }>();
      let resetUrl: string | null = null;
      if (user) {
        const token = randomToken(24);
        const tokenHash = await sha256Hex(token);
        const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        await db.prepare("INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, tokenHash, expires, new Date().toISOString()).run();
        // Demo mode shows the link because no email provider is connected. Connect an email service for production.
        resetUrl = `/reset-password?token=${token}`;
      }
      return ok({ message: "If an account exists for this email, a password reset link is ready. The link expires in 30 minutes.", resetUrl });
    }

    if (action === "reset") {
      const token = value(body, "token");
      const password = value(body, "password");
      if (!token) return fail("The reset link is invalid.");
      if (!validatePassword(password)) return fail("Password must be at least 8 characters and include a letter and a number.");
      const tokenHash = await sha256Hex(token);
      const reset = await db.prepare("SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?").bind(tokenHash).first<{ id: string; user_id: string; expires_at: string; used_at: string | null }>();
      if (!reset || reset.used_at || Date.parse(reset.expires_at) < Date.now()) return fail("This reset link is invalid or has expired. Request a new one.");
      const passwordHash = await hashPassword(password);
      const now = new Date().toISOString();
      await db.batch([
        db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(passwordHash, reset.user_id),
        db.prepare("UPDATE password_resets SET used_at = ? WHERE id = ?").bind(now, reset.id),
        db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(reset.user_id),
      ]);
      await writeAudit(db, reset.user_id, "auth.password_reset", "user", reset.user_id, "Password reset with a one-time link.");
      return ok({ message: "Password changed. You can log in with your new password." });
    }

    return fail("Unknown authentication action.", 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    return fail(message);
  }
}
