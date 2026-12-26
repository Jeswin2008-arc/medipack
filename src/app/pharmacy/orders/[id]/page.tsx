import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BadgeCheck, CheckCircle2, Clock, ExternalLink, FileCheck2, Mail, MapPin, PackageCheck, Phone, Printer, QrCode, ShieldAlert, ShieldCheck, Truck } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { BatchForm, CopyButton, FulfilmentForm, PrescriptionReview } from "@/components/PharmacyOrderActions";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getBatchesForOrder, getMedicines, getOrderForPharmacy, getPharmacyByUserId } from "@/lib/data";
import { ORDER_STATUS_LABEL, cn, dateLabel, dateTimeLabel, inr, timeLabel } from "@/lib/format";
import type { PrescriptionRow } from "@/lib/types";

export const metadata: Metadata = { title: "Order details" };
export const dynamic = "force-dynamic";

const FLOW = ["order_received", "prescription_verification_pending", "prescription_verified", "packaging_in_progress", "ready_for_dispatch", "out_for_delivery", "delivered"];

interface PacketStats {
  count: number;
  taken: number;
  missed: number;
  first_date: string | null;
  last_date: string | null;
  total_tablets: number;
}

export default async function PharmacyOrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["pharmacy"]);
  const { id } = await params;
  const db = await getDb();
  const pharmacy = await getPharmacyByUserId(db, user.id);
  if (!pharmacy || pharmacy.status !== "approved") redirect("/pharmacy");
  const order = await getOrderForPharmacy(db, id, pharmacy.id);
  if (!order) notFound();

  const [rx, batches, packetStats, allMedicines] = await Promise.all([
    order.prescription_id
      ? db.prepare("SELECT * FROM prescriptions WHERE id = ?").bind(order.prescription_id).first<PrescriptionRow>()
      : Promise.resolve(null),
    getBatchesForOrder(db, order.id),
    db
      .prepare(
        `SELECT COUNT(*) AS count,
                COALESCE(SUM(CASE WHEN status = 'taken' THEN 1 ELSE 0 END), 0) AS taken,
                COALESCE(SUM(CASE WHEN status = 'missed' THEN 1 ELSE 0 END), 0) AS missed,
                MIN(packet_date) AS first_date, MAX(packet_date) AS last_date,
                COALESCE((SELECT SUM(pi.quantity) FROM packet_items pi JOIN daily_packets dp ON dp.id = pi.packet_id WHERE dp.order_id = ?), 0) AS total_tablets
         FROM daily_packets WHERE order_id = ?`,
      )
      .bind(order.id, order.id)
      .first<PacketStats>(),
    getMedicines(db, order.patient_user_id),
  ]);

  const activeMeds = allMedicines.filter((m) => m.is_active === 1 && (m.schedules?.length ?? 0) > 0).map((m) => ({ id: m.id, name: m.name, strength: m.strength }));
  const stats: PacketStats = packetStats ?? { count: 0, taken: 0, missed: 0, first_date: null, last_date: null, total_tablets: 0 };
  const hasPackets = Number(stats.count) > 0;
  const paid = order.payment_status === "paid";
  const rxVerified = rx?.status === "verified";
  const rxRejected = rx?.status === "rejected";
  const canReview = Boolean(paid && rx && rx.status !== "rejected" && order.status === "prescription_verification_pending");
  const canBatches = rxVerified && ["prescription_verified", "packaging_in_progress"].includes(order.status);
  const canGenerate = rxVerified && ["prescription_verified", "packaging_in_progress"].includes(order.status);
  const delivered = order.status === "delivered";
  const flowIndex = FLOW.indexOf(order.status);
  const phoneHref = (order.patient_phone ?? "").replace(/\s/g, "");
  const fileUrl = rx?.file_key ? `/api/file?key=${encodeURIComponent(rx.file_key)}` : "";
  const isImage = /\.(svg|png|jpe?g|webp)$/i.test(rx?.file_key ?? "");
  const planEnd = order.plan_end ?? "";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pharmacy order"
        title={order.order_number}
        subtitle={`${order.patient_name} · ${order.plan_days ?? 30}-day plan · placed ${dateTimeLabel(order.created_at)}`}
        actions={
          <>
            <Link href="/pharmacy/orders" className="btn btn-secondary min-h-[46px]"><ArrowLeft size={17} /> All orders</Link>
            {order.patient_phone && <a href={`tel:${phoneHref}`} className="btn btn-primary min-h-[46px]"><Phone size={17} /> Call patient</a>}
            {hasPackets && <Link href={`/print/labels/${order.id}`} target="_blank" className="btn btn-navy min-h-[46px]"><Printer size={17} /> Print labels</Link>}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <StatusBadge status={order.status} />
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${paid ? "bg-mint text-green-dark" : "bg-amber-100 text-amber-800"}`}>{paid ? "Payment received" : "Payment pending"}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">{pharmacy.name} · Licence {pharmacy.licence_number}</span>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">Plan ends {dateLabel(planEnd)}</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
              <div className="flex items-start gap-3.5">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${rxVerified ? "bg-mint text-green-dark" : rxRejected ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}><FileCheck2 size={22} /></span>
                <div>
                  <h2 className="text-xl font-extrabold text-navy">1. Prescription verification</h2>
                  <p className="mt-0.5 text-sm text-slate-600">Review the uploaded prescription against the patient&apos;s medicine list before you approve packing.</p>
                </div>
              </div>
              <span className={`shrink-0 self-start rounded-full px-3 py-1 text-xs font-extrabold sm:self-auto ${rxVerified ? "bg-mint text-green-dark" : rxRejected ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"}`}>{rxVerified ? "Verified" : rxRejected ? "Needs attention" : "Pending review"}</span>
            </div>

            <div className="grid gap-6 p-5 md:p-6 lg:grid-cols-[1.05fr_0.95fr]">
              <div>
                {rx ? (
                  <>
                    <div className="overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-100">
                      {isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={fileUrl} alt={`Prescription uploaded by ${order.patient_name}`} className="max-h-[460px] w-full bg-white object-contain" />
                      ) : (
                        <iframe src={fileUrl} title={`Prescription uploaded by ${order.patient_name}`} className="h-[460px] w-full bg-white" />
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate font-bold text-navy">{rx.file_name}</span>
                      <a href={fileUrl} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1.5 text-sm"><ExternalLink size={15} /> Open full document</a>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">Private medical document. View it only for this order. Do not download, share or store it outside MediPack.</p>
                  </>
                ) : (
                  <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-6 text-center">
                    <ShieldAlert size={28} className="text-amber-700" />
                    <p className="mt-2 font-extrabold text-navy">No prescription attached</p>
                    <p className="mt-1 text-sm text-amber-900">Contact the patient through the details on this page. Do not dispense without a verified prescription.</p>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Medicines the patient listed</p>
                  <ul className="mt-2.5 space-y-2">
                    {allMedicines.filter((m) => m.is_active === 1).map((m) => (
                      <li key={m.id} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm">
                        <p className="font-extrabold text-navy">{m.name} · {m.strength}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{m.schedules?.map((s) => `${s.slot} ${timeLabel(s.exact_time)} · ${s.dose_quantity} tab${s.dose_quantity === 1 ? "" : "s"} · ${s.food_relation} food`).join(" | ") || "No schedule"} · {m.doctor_name}</p>
                      </li>
                    ))}
                    {allMedicines.filter((m) => m.is_active === 1).length === 0 && <li className="text-sm text-slate-500">No active medicines listed.</li>}
                  </ul>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500">Check every line against the prescription. If anything does not match, reject the prescription with a clear reason.</p>
                </div>

                {canReview && rx && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <PrescriptionReview orderId={order.id} fileName={rx.file_name} />
                  </div>
                )}
                {rxVerified && rx && (
                  <div className="flex items-start gap-3 rounded-2xl border border-mint-strong bg-mint px-4 py-3.5 text-sm leading-relaxed text-green-dark">
                    <BadgeCheck size={20} className="mt-0.5 shrink-0" />
                    <span><strong>Prescription verified</strong>{rx.verified_at ? ` on ${dateTimeLabel(rx.verified_at)}` : ""}. Batch entry and packet generation are now allowed for this order.</span>
                  </div>
                )}
                {rxRejected && rx && (
                  <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm leading-relaxed text-rose-900">
                    <ShieldAlert size={20} className="mt-0.5 shrink-0" />
                    <span><strong>Prescription not verified.</strong> {rx.rejection_reason ? `Reason given: ${rx.rejection_reason}. ` : ""}No medicine may be packed. The patient has been asked to contact MediPack support.</span>
                  </div>
                )}
                {!canReview && rx?.status === "pending" && !paid && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">This order is not paid yet. Prescription review unlocks after payment is confirmed.</div>
                )}
              </div>
            </div>
          </section>

          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-soft text-brand"><ShieldCheck size={22} /></span>
              <div>
                <h2 className="text-xl font-extrabold text-navy">2. Medicine batches &amp; expiry</h2>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">Record the batch number and expiry date printed on each medicine pack. Every scheduled medicine needs a batch that stays valid through the plan end date, {dateLabel(planEnd)}.</p>
              </div>
            </div>

            {batches.length === 0 ? (
              <p className="mt-4 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">No batches recorded yet.</p>
            ) : (
              <div className="table-wrap mt-4">
                <table className="data-table" style={{ minWidth: 640 }}>
                  <thead><tr><th>Medicine</th><th>Batch number</th><th>Expiry date</th><th>Quantity</th><th>Verified</th></tr></thead>
                  <tbody>
                    {batches.map((batch) => (
                      <tr key={batch.id}>
                        <td className="font-bold text-navy">{batch.medicine_name}</td>
                        <td><span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-navy">{batch.batch_number}</span></td>
                        <td>{dateLabel(batch.expiry_date)}<p className="mt-0.5 text-xs text-green-dark">Valid through plan end</p></td>
                        <td>{batch.quantity_available}</td>
                        <td>{dateTimeLabel(batch.verified_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canBatches ? (
              activeMeds.length > 0 ? (
                <div className="mt-5">
                  <h3 className="mb-2.5 text-sm font-extrabold uppercase tracking-wider text-slate-500">Add a verified batch</h3>
                  <BatchForm orderId={order.id} medicines={activeMeds} minExpiry={planEnd} />
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-relaxed text-amber-900">This patient has no active medicines with a schedule, so packets cannot be generated. Contact the patient and ask them to check My Medicines, or contact MediPack support.</div>
              )
            ) : (
              <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3.5 text-sm leading-relaxed text-slate-600">
                {delivered ? "Batch records are locked after delivery." : !rxVerified ? "Batch entry unlocks after the prescription is verified." : "This order is already ready for dispatch or delivered. Batch records are locked."}
              </div>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-700" /> Never use a batch that expires before the plan ends. The system rejects an earlier expiry date. If the pack in your hand expires too soon, do not use it.</p>
          </section>

          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700"><QrCode size={22} /></span>
              <div>
                <h2 className="text-xl font-extrabold text-navy">3. Daily packets &amp; QR labels</h2>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">Generate one labelled packet for every day and timing in the plan, then print the labels. Each packet gets a unique QR code and its expiry is set to the plan end date, which is on or before every recorded batch expiry.</p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Packets generated</p><p className="mt-1 text-2xl font-extrabold text-navy">{stats.count}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Total tablets packed</p><p className="mt-1 text-2xl font-extrabold text-navy">{stats.total_tablets}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Date range</p><p className="mt-1 text-sm font-extrabold text-navy">{stats.first_date ? `${dateLabel(stats.first_date)} → ${dateLabel(stats.last_date)}` : "Not generated"}</p></div>
              <div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Dose confirmations</p><p className="mt-1 text-sm font-extrabold text-navy">{stats.taken} taken · {stats.missed} missed</p></div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {canGenerate ? (
                <ActionButton action="pharmacy.generatePackets" payload={{ orderId: order.id }} className="btn btn-primary min-h-[50px]" busyText="Generating packets…">
                  <PackageCheck size={19} /> {hasPackets ? "Generate any missing packets" : "Generate daily packets"}
                </ActionButton>
              ) : (
                <span className="rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">{!rxVerified ? "Packet generation unlocks after prescription verification." : delivered ? "Packets were prepared and the order is delivered. Labels remain available for reprinting." : "Packets are already generated. Continue with dispatch below."}</span>
              )}
              {hasPackets && (
                <Link href={`/print/labels/${order.id}`} target="_blank" className="btn btn-navy min-h-[50px]"><Printer size={18} /> Print / download packet labels</Link>
              )}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">Packet generation is safe to re-run: existing packets are never duplicated or changed. The system refuses to generate packets if any scheduled medicine lacks a batch that is valid through {dateLabel(planEnd)}.</p>
          </section>

          <section className="card p-5 md:p-6">
            <div className="flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-mint text-green-dark"><Truck size={22} /></span>
              <div>
                <h2 className="text-xl font-extrabold text-navy">4. Packaging, dispatch &amp; delivery</h2>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">Move the order through the remaining steps. The customer sees each update and gets a notification.</p>
              </div>
            </div>
            <div className="mt-4">
              {["packaging_in_progress", "ready_for_dispatch", "out_for_delivery"].includes(order.status) ? (
                <FulfilmentForm orderId={order.id} status={order.status} initialPartnerName={order.delivery_partner_name ?? ""} initialPartnerPhone={order.delivery_partner_phone ?? ""} initialTracking={order.tracking_number ?? ""} />
              ) : delivered ? (
                <div className="flex items-start gap-3 rounded-2xl border border-mint-strong bg-mint px-4 py-4 text-sm leading-relaxed text-green-dark">
                  <CheckCircle2 size={21} className="mt-0.5 shrink-0" />
                  <span><strong>Delivered{order.delivered_at ? ` on ${dateTimeLabel(order.delivered_at)}` : ""}.</strong> Delivery partner: {order.delivery_partner_name ?? "—"}{order.delivery_partner_phone ? ` (${order.delivery_partner_phone})` : ""}. Tracking: {order.tracking_number ?? "—"}. The patient has been notified and can confirm daily doses.</span>
                </div>
              ) : (
                <div className="rounded-2xl bg-slate-50 px-4 py-3.5 text-sm leading-relaxed text-slate-600">Dispatch steps unlock after packets are generated. The next step is to mark the order <strong>Ready for dispatch</strong>.</div>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-5 md:p-6">
            <h2 className="text-lg font-extrabold text-navy">Patient &amp; delivery</h2>
            <div className="mt-3 rounded-2xl bg-navy p-4 text-white">
              <p className="text-[1.02rem] font-extrabold">{order.patient_name}</p>
              <p className="mt-0.5 text-sm text-sky-soft/80">{order.patient_email}</p>
              {order.patient_phone && <p className="text-sm text-sky-soft/80">{order.patient_phone}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {order.patient_phone && <a href={`tel:${phoneHref}`} className="btn btn-secondary btn-sm min-h-[40px]"><Phone size={15} /> Call</a>}
                <a href={`mailto:${order.patient_email}?subject=${encodeURIComponent(`MediPack order ${order.order_number}`)}`} className="btn btn-secondary btn-sm min-h-[40px]"><Mail size={15} /> Email</a>
                {order.patient_phone && <CopyButton value={order.patient_phone} label="Copy phone" />}
              </div>
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
              <MapPin size={18} className="mt-0.5 shrink-0 text-brand" />
              <span><strong className="block text-navy">Delivery address</strong>{order.delivery_address}, {order.delivery_city} {order.delivery_pincode}, {order.delivery_state}</span>
            </div>
            {order.notes && <p className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"><strong>Patient note:</strong> {order.notes}</p>}
          </section>

          <section className="card p-5 md:p-6">
            <h2 className="text-lg font-extrabold text-navy">Order summary</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Plan</dt><dd className="font-bold text-navy">{order.plan_days ?? 30} days</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Plan period</dt><dd className="font-bold text-navy">{dateLabel(order.plan_start)} → {dateLabel(order.plan_end)}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Medicine estimate</dt><dd className="font-bold text-navy">{inr(order.medicine_charges)}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Packaging charges</dt><dd className="font-bold text-navy">{inr(order.packaging_charges)}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Delivery charges</dt><dd className="font-bold text-navy">{order.delivery_charges === 0 ? "Free" : inr(order.delivery_charges)}</dd></div>
              <div className="flex items-center justify-between gap-3 border-t border-dashed border-slate-200 pt-2.5"><dt className="font-extrabold text-navy">Total</dt><dd className="text-lg font-extrabold text-navy">{inr(order.total_amount)}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Invoice</dt><dd className="font-bold text-navy">{order.invoice_number}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Est. delivery</dt><dd className="font-bold text-navy">{dateLabel(order.estimated_delivery_date)}</dd></div>
              {order.tracking_number && <div className="flex items-center justify-between gap-3"><dt className="text-slate-600">Tracking</dt><dd className="font-mono text-xs font-bold text-navy">{order.tracking_number}</dd></div>}
            </dl>
          </section>

          <section className="card p-5 md:p-6">
            <h2 className="text-lg font-extrabold text-navy">Order timeline</h2>
            <ol className="mt-4 space-y-0">
              {FLOW.map((step, index, list) => {
                const done = index < flowIndex || (index === flowIndex && delivered);
                const current = index === flowIndex && !delivered;
                return (
                  <li key={step} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold", done ? "bg-mint text-green-dark" : current ? "bg-brand text-white" : "bg-slate-100 text-slate-400", current && "ring-4 ring-sky-mid")}>{done ? <CheckCircle2 size={15} /> : index + 1}</span>
                      {index < list.length - 1 && <span className={cn("my-1 h-5 w-0.5", done ? "bg-mint-strong" : "bg-slate-200")} />}
                    </div>
                    <p className={cn("pb-3 text-sm", done || current ? "font-extrabold text-navy" : "font-semibold text-slate-400")}>{ORDER_STATUS_LABEL[step]}</p>
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="rounded-2xl border border-sky-mid bg-sky-soft px-4 py-3.5 text-xs leading-relaxed text-navy-700">
            <Clock size={15} className="mb-1 inline text-brand" /> Updates save immediately. If you lose your connection, reload this order to see the latest saved step.
          </div>
        </aside>
      </div>
    </div>
  );
}
