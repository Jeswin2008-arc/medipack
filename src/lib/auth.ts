import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextResponse } from "next/server";
import type { D1Database } from "@cloudflare/workers-types";
import { randomToken, sha256Hex } from "./crypto";
import type { Role, SessionUser } from "./types";

export const SESSION_COOKIE = "medipack_session";
const SESSION_DAYS = 30;

export async function createSession(db: D1Database, userId: string) {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db
    .prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, tokenHash, expires.toISOString(), new Date().toISOString())
    .run();
  return { token, expires };
}

export function setSessionCookie(response: NextResponse, token: string, expires: Date, requestUrl: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: requestUrl.startsWith("https://"),
    path: "/",
    expires,
  });
}

export function clearSessionCookie(response: NextResponse, requestUrl: string) {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: requestUrl.startsWith("https://"),
    path: "/",
    maxAge: 0,
  });
}

async function userForToken(db: D1Database, token: string | undefined | null): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.phone, u.is_active, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? LIMIT 1`,
    )
    .bind(tokenHash)
    .first<SessionUser & { is_active: number; expires_at: string }>();
  if (!row || row.is_active !== 1) return null;
  if (Date.parse(row.expires_at) < Date.now()) return null;
  return { id: row.id, email: row.email, full_name: row.full_name, role: row.role, phone: row.phone };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const { getDb } = await import("./db");
  const db = await getDb();
  return userForToken(db, token);
}

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) redirect("/dashboard");
  return user;
}

export function getBearerOrCookieToken(request: Request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export async function authenticateRequest(db: D1Database, request: Request): Promise<SessionUser | null> {
  const token = getBearerOrCookieToken(request);
  return userForToken(db, token);
}

export async function destroySessionFromRequest(db: D1Database, request: Request) {
  const token = getBearerOrCookieToken(request);
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}

export function getRequestOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  return host ? `${proto}://${host}` : url.origin;
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const expected = new URL(getRequestOrigin(request));
    return originUrl.protocol === expected.protocol && originUrl.host === expected.host;
  } catch {
    return false;
  }
}
