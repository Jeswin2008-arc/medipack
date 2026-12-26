import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { authenticateRequest } from "@/lib/auth";
import { getPatientProfile, getPrescriptions } from "@/lib/data";

function csvCell(value: string | number | null | undefined) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  try {
    const db = await getDb();
    const user = await authenticateRequest(db, request);
    if (!user) return NextResponse.json({ ok: false, error: "Please log in to download a schedule." }, { status: 401 });
    const patientId = new URL(request.url).searchParams.get("patient") || user.id;
    let allowed = user.id === patientId || user.role === "admin";
    if (!allowed && user.role === "caregiver") {
      const link = await db.prepare("SELECT id FROM caregiver_connections WHERE caregiver_user_id = ? AND patient_user_id = ? AND status = 'active'").bind(user.id, patientId).first();
      allowed = Boolean(link);
    }
    if (!allowed) return NextResponse.json({ ok: false, error: "You do not have access to this schedule." }, { status: 403 });

    const profile = await getPatientProfile(db, patientId);
    const rows = (
      await db
        .prepare(
          `SELECT m.name, m.strength, m.doctor_name, m.special_instructions, m.start_date, m.end_date, m.is_active,
                  ms.slot, ms.exact_time, ms.dose_quantity, ms.food_relation, p.status AS rx_status
           FROM medicine_schedules ms JOIN medicines m ON m.id = ms.medicine_id
           LEFT JOIN prescriptions p ON p.id = m.prescription_id
           WHERE ms.patient_user_id = ? AND m.is_active = 1
           ORDER BY CASE ms.slot WHEN 'morning' THEN 1 WHEN 'afternoon' THEN 2 ELSE 3 END, ms.exact_time, m.name`,
        )
        .bind(patientId)
        .all<{ name: string; strength: string; doctor_name: string; special_instructions: string | null; start_date: string; end_date: string; is_active: number; slot: string; exact_time: string; dose_quantity: number; food_relation: string; rx_status: string | null }>()
    ).results;
    const prescriptions = await getPrescriptions(db, patientId);
    const header = ["Patient", "Medicine", "Strength", "Slot", "Exact time (IST)", "Tablets per dose", "Food relation", "Start date", "End date", "Prescribing doctor", "Special instructions", "Prescription status"];
    const lines = [header.map(csvCell).join(",")];
    for (const row of rows) {
      const rx = prescriptions.find((p) => p.status === "verified");
      lines.push([profile?.full_name ?? patientId, row.name, row.strength, row.slot, row.exact_time, row.dose_quantity, row.food_relation === "before" ? "Before food" : "After food", row.start_date, row.end_date, row.doctor_name, row.special_instructions ?? "", rx ? rx.status : row.rx_status ?? "not uploaded"].map(csvCell).join(","));
    }
    const csv = `\uFEFF${lines.join("\r\n")}\r\n`;
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="MediPack-medicine-schedule-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not create the schedule download." }, { status: 500 });
  }
}
