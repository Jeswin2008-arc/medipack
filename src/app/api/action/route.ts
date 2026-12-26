import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { authenticateRequest, isSameOrigin } from "@/lib/auth";
import { handleAction } from "@/lib/actions";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "Request origin is not allowed." }, { status: 403 });
  }
  try {
    const db = await getDb();
    const user = await authenticateRequest(db, request);
    if (!user) {
      return NextResponse.json({ ok: false, error: "Please log in to continue." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    const body = (await request.json()) as { action?: string; payload?: Record<string, unknown> };
    if (!body.action) throw new Error("Missing action.");
    const data = await handleAction(db, user, body.action, body.payload ?? {});
    return NextResponse.json({ ok: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
    return NextResponse.json({ ok: false, error: message }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
}
