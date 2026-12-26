import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { PacketBoard } from "@/components/PacketBoard";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPacketsForPatientOnDate } from "@/lib/data";
import { runLifecycleJobs } from "@/lib/packets";
import { dateLabel, todayIST } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CustomerPacketsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser(["customer"]);
  const params = await searchParams;
  const db = await getDb();
  await runLifecycleJobs(db);
  const today = todayIST();
  const dates = (
    await db
      .prepare(
        `SELECT DISTINCT dp.packet_date FROM daily_packets dp JOIN orders o ON o.id = dp.order_id
         WHERE dp.patient_user_id = ? AND o.status = 'delivered' ORDER BY dp.packet_date LIMIT 400`,
      )
      .bind(user.id)
      .all<{ packet_date: string }>()
  ).results.map((r) => r.packet_date);
  const requested = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : "";
  const fallbackDate = dates.includes(today) ? today : [...dates].reverse().find((d) => d <= today) ?? dates[0] ?? today;
  const date = requested || fallbackDate;
  const packets = await getPacketsForPatientOnDate(db, user.id, date);
  const missedTotal = (
    await db.prepare("SELECT COUNT(*) AS c FROM daily_packets WHERE patient_user_id = ? AND status = 'missed'").bind(user.id).first<{ c: number }>()
  )?.c ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Smart daily packet system"
        title="Daily Packets"
        subtitle="Each packet shows your name, date, packet number, medicine names, tablet quantities, time, food instructions, QR label and prescription verification status."
        actions={
          <>
            <Link href="/print/schedule" target="_blank" className="btn btn-secondary min-h-[46px]">Print schedule</Link>
            <a href="/api/export/schedule" className="btn btn-secondary min-h-[46px]">Download schedule</a>
          </>
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-sky-mid bg-sky-soft/70 px-4 py-3.5 text-sm leading-relaxed text-navy-700 sm:flex-row sm:items-center sm:justify-between">
        <span><strong>Confirm each packet only after you take it.</strong> A dose not confirmed within 60 minutes is marked missed and your linked caregiver is notified.</span>
        {missedTotal > 0 && <span className="shrink-0 rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-800">{missedTotal} missed packet{missedTotal === 1 ? "" : "s"} in your history</span>}
      </div>

      <PacketBoard packets={packets} date={date} availableDates={dates} patientName={user.full_name} />

      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm leading-relaxed text-rose-900">
        <strong>Missed a dose?</strong> Do not take an extra dose. Follow your prescription or contact a healthcare professional if you are unsure. If you did take the packet late, use the &ldquo;I took this packet late&rdquo; button so your record and caregiver update stay accurate. Packets shown for {dateLabel(date)} were prepared from a verified prescription.
      </div>
    </div>
  );
}
