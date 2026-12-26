import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { ArrowLeft, Printer } from "lucide-react";
import { PrintButton } from "@/components/PrintButton";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getOrderById, getPacketsForOrder } from "@/lib/data";
import { canViewOrder } from "@/lib/access";
import { SLOT_LABEL, dateLabel, longDate, timeLabel } from "@/lib/format";

export const metadata: Metadata = { title: "Printable packet labels" };
export const dynamic = "force-dynamic";

export default async function PrintLabelsPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ day?: string; all?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { orderId } = await params;
  const query = await searchParams;
  const db = await getDb();
  const order = await getOrderById(db, orderId);
  if (!order || !(await canViewOrder(db, user, order, true))) notFound();
  const packets = await getPacketsForOrder(db, order.id);

  const backHref = user.role === "pharmacy" ? `/pharmacy/orders/${order.id}` : user.role === "customer" ? "/customer/orders" : user.role === "caregiver" ? "/caregiver" : "/admin/orders";
  const allDays = packets.map((p) => p.day_number);
  const firstDay = allDays.length > 0 ? Math.min(...allDays) : 1;
  const maxDay = allDays.length > 0 ? Math.max(...allDays) : 1;
  const requestedDay = Number(query.day);
  const selectedDay = Number.isFinite(requestedDay) && allDays.includes(requestedDay) ? requestedDay : firstDay;
  const showAll = query.all === "1";
  const visible = showAll ? packets : packets.filter((p) => p.day_number === selectedDay);

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  const base = `${proto}://${host}`;
  const qrByPacket = new Map<string, string>();
  await Promise.all(
    visible.map(async (packet) => {
      const dataUrl = await QRCode.toDataURL(`${base}/verify/${packet.qr_token}`, { margin: 1, width: 180, color: { dark: "#0b2545", light: "#ffffff" } });
      qrByPacket.set(packet.id, dataUrl);
    }),
  );

  const groups: { date: string; day: number; packets: typeof packets }[] = [];
  for (const packet of visible) {
    let group = groups.find((g) => g.date === packet.packet_date);
    if (!group) {
      group = { date: packet.packet_date, day: packet.day_number, packets: [] };
      groups.push(group);
    }
    group.packets.push(packet);
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <div className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"><ArrowLeft size={16} /> Back</Link>
              <h1 className="mt-1 text-2xl font-extrabold text-navy">Packet labels · {order.order_number}</h1>
              <p className="mt-0.5 text-sm text-slate-600">{order.patient_name} · {order.plan_days ?? 30}-day plan · Prescription verified. Cut along the dashed lines and stick each label on its sealed packet.</p>
            </div>
            <PrintButton label={showAll ? `Print all ${groups.length} label pages` : `Print labels for day ${selectedDay}`} />
          </div>
          {packets.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm">
              <form method="get" className="flex flex-wrap items-center gap-2">
                <label htmlFor="label-day" className="font-bold text-navy">Show a single day:</label>
                <input id="label-day" name="day" type="number" min={1} max={maxDay} defaultValue={selectedDay} className="input w-24 py-2" />
                <button type="submit" className="btn btn-secondary btn-sm min-h-[40px]">Show day</button>
              </form>
              {showAll ? (
                <Link href={`?day=${selectedDay}`} className="link text-sm">Show only day {selectedDay}</Link>
              ) : (
                <Link href="?all=1" className="link text-sm">Print all {maxDay} days ({packets.length} labels, {groups.length > 0 ? "" : ""}large job)</Link>
              )}
              <span className="text-xs text-slate-500">Packets generated: {packets.length} · plan end {dateLabel(order.plan_end ?? "")}</span>
            </div>
          )}
        </div>
      </div>

      {packets.length === 0 ? (
        <div className="mx-auto max-w-3xl px-4 py-16">
          <div className="card p-8 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Printer size={30} /></span>
            <h2 className="mt-4 text-2xl font-extrabold text-navy">No packet labels yet</h2>
            <p className="mx-auto mt-2 max-w-lg text-[0.98rem] leading-relaxed text-slate-600">Labels can be printed only after the pharmacy verifies the prescription, records valid medicine batches and generates daily packets.</p>
            <Link href={backHref} className="btn btn-primary mt-5">Back to order</Link>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[190mm] px-3 py-6 print:max-w-none print:p-0">
          {groups.map((group) => (
            <section key={group.date} className="print-page mb-8 print:mb-0">
              <div className="mb-2 hidden items-center justify-between text-[10px] font-bold text-slate-500 print:flex">
                <span>MediPack · {order.order_number} · Day {group.day}</span>
                <span>{longDate(group.date)}</span>
              </div>
              <div className="space-y-4 print:space-y-3">
                {group.packets.map((packet) => (
                  <article key={packet.id} className="print-card overflow-hidden rounded-2xl border-2 border-navy bg-white">
                    <div className="flex items-center justify-between gap-3 bg-navy px-4 py-2.5 text-white">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-mid">MediPack daily medicine packet</p>
                        <p className="truncate text-xl font-extrabold leading-tight">{packet.patient_name} · {SLOT_LABEL[packet.slot]} Packet</p>
                      </div>
                      <div className="shrink-0 rounded-xl bg-white px-3 py-1 text-right text-navy">
                        <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500">Day {packet.day_number}</p>
                        <p className="text-[11px] font-extrabold leading-tight">{order.order_number}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-[1fr_auto] gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <p className="text-lg font-extrabold text-navy">{longDate(packet.packet_date)}</p>
                          <p className="rounded-full bg-sky-soft px-3 py-1 text-sm font-extrabold text-navy-700">Take at {timeLabel(packet.scheduled_time)} IST</p>
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500">Packet no. {packet.packet_number} · Prescription verified by a licensed pharmacist</p>

                        <table className="mt-2.5 w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-slate-300 text-[9px] font-extrabold uppercase tracking-wider text-slate-500">
                              <th className="py-1.5 pr-2">Medicine</th>
                              <th className="w-[68px] py-1.5 pr-2">Qty</th>
                              <th className="w-[95px] py-1.5">Food</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(packet.items ?? []).map((item) => (
                              <tr key={item.id} className="border-b border-slate-100 align-top">
                                <td className="py-2 pr-2">
                                  <p className="text-[14px] font-extrabold leading-snug text-navy">{item.medicine_name} <span className="font-semibold text-slate-500">· {item.strength}</span></p>
                                  {item.special_instructions && <p className="mt-0.5 text-[10px] leading-snug text-slate-600">{item.special_instructions}</p>}
                                </td>
                                <td className="py-2 pr-2 text-[14px] font-extrabold text-navy">{item.quantity} tab{item.quantity === 1 ? "" : "s"}</td>
                                <td className="py-2 text-[11px] font-bold text-navy-700">{item.food_relation === "before" ? "Before food" : "After food"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="rounded-lg bg-navy px-3 py-1.5 text-sm font-extrabold text-white">Total: {packet.total_tablets ?? 0} tablets</p>
                          <p className="text-[11px] font-extrabold text-slate-700">Packet expiry: {dateLabel(packet.expiry_date)}</p>
                        </div>
                        <p className="mt-2 text-[10px] leading-snug text-slate-600">Confirm this dose in MediPack after you take it. If missed, do not take an extra dose; follow your prescription or contact a healthcare professional. Keep out of reach of children.</p>
                      </div>

                      <div className="flex w-[112px] shrink-0 flex-col items-center justify-start border-l border-dashed border-slate-300 pl-4 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={qrByPacket.get(packet.id)} alt={`QR code for packet ${packet.packet_number}`} className="h-[104px] w-[104px]" />
                        <p className="mt-1 text-[8px] font-extrabold uppercase tracking-wider text-slate-500">Scan to verify packet</p>
                        <p className="mt-0.5 break-all font-mono text-[7px] leading-tight text-slate-400">{packet.qr_token.slice(0, 12)}…</p>
                        <p className="mt-3 text-[9px] font-extrabold text-navy">{packet.pharmacy_name ?? order.pharmacy_name}</p>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
