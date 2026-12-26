"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, MessageSquareWarning, Phone, Send } from "lucide-react";
import { apiPost, errorMessage } from "@/lib/client";
import { dateTimeLabel } from "@/lib/format";
import type { ComplaintRow } from "@/lib/types";

const STATUS_TONE: Record<string, string> = {
  open: "bg-amber-100 text-amber-800",
  in_review: "bg-sky-100 text-sky-800",
  resolved: "bg-mint text-green-dark",
};
const STATUS_LABEL: Record<string, string> = { open: "Open", in_review: "In review", resolved: "Resolved" };

export function SupportPanel({
  orders,
  complaints,
  supportPhone,
  supportEmail,
  supportHours,
}: {
  orders: { id: string; orderNumber: string }[];
  complaints: ComplaintRow[];
  supportPhone: string;
  supportEmail: string;
  supportHours: string;
}) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [orderId, setOrderId] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await apiPost<{ message: string }>("complaint.create", { subject, message: text, orderId });
      setMessage(result.message);
      setSubject("");
      setOrderId("");
      setText("");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
      <div className="space-y-5">
        <div className="card p-5 md:p-6">
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-navy"><MessageSquareWarning size={21} className="text-brand" /> Send feedback or a complaint</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">Tell us what went wrong or what could be better. Our support team replies in the complaint history and by notification.</p>
          {error && <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800" role="alert">{error}</div>}
          {message && <div className="mt-4 rounded-2xl border border-mint-strong bg-mint px-4 py-3 text-sm font-semibold text-green-dark" role="status">{message}</div>}
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div>
              <label className="label" htmlFor="sup-order">Related order (optional)</label>
              <select id="sup-order" className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                <option value="">Not about a specific order</option>
                {orders.map((order) => <option key={order.id} value={order.id}>{order.orderNumber}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="sup-subject">Subject</label>
              <input id="sup-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Packet label question" required />
            </div>
            <div>
              <label className="label" htmlFor="sup-message">Message</label>
              <textarea id="sup-message" className="input min-h-[130px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Share the details so we can help quickly." required />
            </div>
            <button type="submit" className="btn btn-primary min-h-[50px] w-full" disabled={busy}><Send size={18} /> {busy ? "Sending…" : "Send to support"}</button>
          </form>
        </div>

        <div className="card p-5 md:p-6">
          <h2 className="text-lg font-extrabold text-navy">Talk to us directly</h2>
          <div className="mt-4 space-y-3 text-sm">
            <a href={`tel:${supportPhone.replace(/\s/g, "")}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 hover:bg-sky-soft"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand shadow-sm"><Phone size={18} /></span><span><span className="block font-extrabold text-navy">{supportPhone}</span><span className="text-xs text-slate-500">{supportHours}</span></span></a>
            <a href={`mailto:${supportEmail}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3 hover:bg-sky-soft"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand shadow-sm"><Mail size={18} /></span><span><span className="block font-extrabold text-navy">{supportEmail}</span><span className="text-xs text-slate-500">Replies within one working day</span></span></a>
          </div>
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">For a medical emergency, call your doctor or go to the nearest hospital. Do not wait for a reply from MediPack support. Never take an extra dose because a packet was missed.</p>
        </div>
      </div>

      <div className="card p-5 md:p-6">
        <h2 className="text-xl font-extrabold text-navy">Your complaints &amp; feedback</h2>
        <p className="mt-1 text-sm text-slate-600">You can see every message you sent and the support team&apos;s reply here.</p>
        {complaints.length === 0 ? (
          <div className="mt-5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
            <p className="font-extrabold text-navy">No messages yet</p>
            <p className="mt-1 text-sm text-slate-500">When you send feedback, it will appear here with its status and our reply.</p>
          </div>
        ) : (
          <ul className="mt-5 space-y-4">
            {complaints.map((complaint) => (
              <li key={complaint.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-navy">{complaint.subject}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{dateTimeLabel(complaint.created_at)}{complaint.order_number ? ` · Order ${complaint.order_number}` : ""}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${STATUS_TONE[complaint.status]}`}>{STATUS_LABEL[complaint.status]}</span>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{complaint.message}</p>
                {complaint.admin_response ? (
                  <div className="mt-3 rounded-2xl border border-sky-mid bg-sky-soft/70 px-4 py-3 text-sm leading-relaxed text-navy-700"><strong>MediPack support:</strong> {complaint.admin_response}</div>
                ) : (
                  <p className="mt-3 text-xs font-semibold text-slate-500">No reply yet. Our team will respond here.</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
