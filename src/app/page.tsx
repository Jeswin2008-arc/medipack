import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  HeartPulse,
  Home,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  Pill,
  QrCode,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Truck,
  Upload,
  UserRound,
  Users,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ContactForm } from "@/components/ContactForm";
import { getCurrentUser } from "@/lib/auth";
import { getApprovedPharmacies } from "@/lib/data";
import { getDb, getSettings } from "@/lib/db";
import { cn } from "@/lib/format";

export const dynamic = "force-dynamic";

const steps = [
  { icon: Upload, title: "Add your prescription", text: "Create an account and enter each medicine exactly as your doctor wrote it. Upload a photo or PDF of the prescription." },
  { icon: Stethoscope, title: "A pharmacist verifies it", text: "A registered pharmacy partner checks your prescription and the medicine batches before anything is packed." },
  { icon: PackageCheck, title: "We pack by date and time", text: "Morning, afternoon and night packets are labelled with your name, date, tablets, food instructions and a QR code." },
  { icon: Bell, title: "You confirm each dose", text: "Large reminders help you stay on track. If a dose is not confirmed, your linked caregiver can get an alert." },
];

const morningMeds = [
  { name: "Telmisartan 40 mg", qty: "1 tablet", food: "Before food" },
  { name: "Metformin 500 mg", qty: "1 tablet", food: "After food" },
];
const afternoonMeds = [
  { name: "Calcium + Vitamin D3 500 mg", qty: "2 tablets", food: "After food" },
];
const nightMeds = [
  { name: "Metformin 500 mg", qty: "1 tablet", food: "After food" },
  { name: "Atorvastatin 10 mg", qty: "1 tablet", food: "After food" },
];

const faqs = [
  { q: "Does MediPack recommend medicines or change my treatment?", a: "No. MediPack never recommends medicines, calculates treatment changes, or decides which medicines can be combined. We only organize and pack what your doctor prescribed. A pharmacy professional verifies every prescription and every packet." },
  { q: "How does prescription verification work?", a: "You upload a clear photo or PDF of your prescription. A registered pharmacy partner reviews it and checks the medicine batches. Only after the prescription is verified can packets be prepared and dispatched." },
  { q: "What happens if I miss a dose?", a: "MediPack shows a missed-dose alert and can notify your linked caregiver. We never tell you to take an extra dose. Follow your prescription, or contact your doctor or pharmacist if you are unsure." },
  { q: "What is inside each daily packet?", a: "Each packet is labelled with the patient name, packet date, packet number, medicine names, individual tablet quantities, scheduled time, before or after food instructions, expiry details and a unique QR code." },
  { q: "What do the 30, 60 and 90-day plans include?", a: "You choose how many days of packets you want. Packaging is charged for each 30-day block. Delivery is charged for 30-day plans and is free for 60 and 90-day plans. The medicine estimate depends on your prescribed tablets, and you see the full total before you pay." },
  { q: "Can my family member help me?", a: "Yes. Share your caregiver code with a family member. Once linked, they can see your daily packets, missed-dose alerts and delivery updates. You can remove their access at any time from Profile & Caregiver." },
  { q: "How is my health information protected?", a: "Your account is protected by a password and private session. Prescription files are stored privately and are not public. Only you, your linked caregiver, your assigned pharmacy and authorized administrators can access relevant records." },
  { q: "Can I pause or change a medicine?", a: "Yes. You can update, pause or resume a medicine from My Medicines. Changes apply to new packets. Packets already prepared by the pharmacy are not changed automatically. For any prescription change, speak to your doctor first." },
];

function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[0.98rem] leading-relaxed text-slate-700">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mint text-green-dark"><Check size={13} strokeWidth={3} /></span>
      <span>{children}</span>
    </li>
  );
}

function DesktopPacket({ slot, time, meds, total, tone }: { slot: string; time: string; meds: { name: string; qty: string; food: string }[]; total: number; tone: "morning" | "afternoon" | "night" }) {
  const styles = {
    morning: { bar: "bg-amber-400", chip: "bg-amber-50 text-amber-900", ring: "ring-amber-200" },
    afternoon: { bar: "bg-brand", chip: "bg-sky-soft text-navy-700", ring: "ring-sky-200" },
    night: { bar: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-900", ring: "ring-indigo-200" },
  }[tone];
  return (
    <article className={cn("card overflow-hidden ring-1", styles.ring)}>
      <div className={cn("h-2 w-full", styles.bar)} />
      <div className="p-5 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500">Max · {slot} Packet</p>
            <p className="mt-1 text-xl font-extrabold text-navy">Date: 20 December</p>
            <p className="mt-0.5 text-sm font-bold text-brand">{time}</p>
          </div>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-extrabold", styles.chip)}><BadgeCheck size={13} /> Verified</span>
        </div>
        <ul className="mt-4 space-y-2.5">
          {meds.map((m) => (
            <li key={m.name} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <div>
                <p className="text-[0.95rem] font-bold text-navy">{m.name}</p>
                <p className="text-xs font-semibold text-slate-500">{m.food}</p>
              </div>
              <span className="whitespace-nowrap text-sm font-extrabold text-navy-700">{m.qty}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center justify-between border-t border-dashed border-slate-200 pt-3">
          <span className="text-sm font-extrabold text-navy">Total: {total} tablets</span>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-white"><QrCode size={21} /></span>
        </div>
      </div>
    </article>
  );
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ contact?: string }> }) {
  const params = await searchParams;
  const db = await getDb();
  const [settings, pharmacies, user] = await Promise.all([getSettings(db), getApprovedPharmacies(db), getCurrentUser()]);
  const packaging = Number(settings.packaging_fee_per_30_days) || 49;
  const delivery = Number(settings.delivery_fee) || 40;
  const freeFrom = Number(settings.free_delivery_from_days) || 60;
  const plans = [30, 60, 90].map((days) => ({
    days,
    packaging: packaging * Math.ceil(days / 30),
    delivery: days >= freeFrom ? 0 : delivery,
    featured: days === 90,
    label: days === 30 ? "Try it for a month" : days === 60 ? "Two months, fewer reorders" : "Best value · longest cover",
  }));

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
          <Logo />
          <nav className="hidden items-center gap-6 text-[0.92rem] font-bold text-slate-600 xl:flex" aria-label="Homepage sections">
            <a href="#how" className="hover:text-brand">How it works</a>
            <a href="#packets" className="hover:text-brand">Daily packets</a>
            <a href="#pharmacies" className="hover:text-brand">Pharmacies</a>
            <a href="#plans" className="hover:text-brand">Plans</a>
            <a href="#family" className="hover:text-brand">Family support</a>
            <a href="#faq" className="hover:text-brand">FAQ</a>
            <a href="#contact" className="hover:text-brand">Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/dashboard" className="btn btn-primary min-h-[46px]">Open dashboard <ArrowRight size={17} /></Link>
            ) : (
              <>
                <Link href="/login" className="hidden rounded-xl px-4 py-2.5 text-sm font-bold text-navy hover:bg-sky-soft sm:inline-flex">Log in</Link>
                <Link href="/signup" className="btn btn-primary min-h-[46px]">Get started <ArrowRight size={17} /></Link>
              </>
            )}
            <details className="relative xl:hidden">
              <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl border-2 border-slate-200 text-navy" aria-label="Open menu">
                <ChevronDown size={21} />
              </summary>
              <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                {[["#how", "How it works"], ["#packets", "Daily packets"], ["#pharmacies", "Pharmacies"], ["#delivery", "Home delivery"], ["#plans", "Plans"], ["#family", "Family support"], ["#faq", "FAQ"], ["#contact", "Contact us"]].map(([href, label]) => (
                  <a key={href} href={href} className="block rounded-xl px-4 py-3 text-sm font-bold text-navy hover:bg-sky-soft">{label}</a>
                ))}
                <Link href="/login" className="mt-1 block rounded-xl bg-navy px-4 py-3 text-sm font-bold text-white">Log in</Link>
              </div>
            </details>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#eef8ff] via-[#f6fbff] to-white">
          <div className="grid-pattern absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-12 md:px-8 md:pb-24 md:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div className="rise">
              <span className="inline-flex items-center gap-2 rounded-full border border-sky-mid bg-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.1em] text-navy-700 shadow-sm">
                <ShieldCheck size={16} className="text-green" /> Verified pharmacy packing · Home delivery
              </span>
              <h1 className="mt-6 text-[2.55rem] font-extrabold leading-[1.06] tracking-tight text-navy sm:text-6xl lg:text-[4.15rem]">
                Never Miss Your <span className="relative whitespace-nowrap text-brand">Medicines<span className="absolute -bottom-1 left-0 h-1.5 w-full rounded-full bg-mint-strong" /></span> Again.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600 md:text-xl">
                One labelled packet for morning, afternoon and night. MediPack organizes your prescribed tablets by date and time, then verified pharmacies pack and deliver them to your door.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/signup?role=customer" className="btn btn-primary min-h-[56px] px-7 text-[1.05rem]">Start your medicine plan <ArrowRight size={19} /></Link>
                <Link href="/login" className="btn btn-secondary min-h-[56px] px-7 text-[1.05rem]"><UserRound size={19} /> Log in to your dashboard</Link>
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {[
                  { icon: BadgeCheck, text: "Licensed pharmacy partners" },
                  { icon: QrCode, text: "QR-checked daily packets" },
                  { icon: HeartPulse, text: "Made for seniors & caregivers" },
                ].map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-center gap-2.5 text-sm font-bold text-navy-700">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand shadow-sm ring-1 ring-sky-mid"><Icon size={18} /></span>
                    {text}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[500px]">
              <div className="absolute -left-10 top-10 h-44 w-44 rounded-full bg-mint-strong/60 blur-2xl" aria-hidden="true" />
              <div className="absolute -right-8 bottom-8 h-52 w-52 rounded-full bg-sky-mid/70 blur-2xl" aria-hidden="true" />
              <div className="relative rounded-[2rem] border border-white/80 bg-white/80 p-4 shadow-[0_35px_80px_-35px_rgba(11,37,69,0.55)] backdrop-blur md:p-6">
                <div className="rounded-[1.5rem] bg-navy p-5 text-white md:p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-sky-mid">Today&apos;s packets</p>
                      <p className="mt-1 text-2xl font-extrabold">Max Sharma</p>
                      <p className="text-sm text-sky-mid">Saturday, 20 December · Day 1</p>
                    </div>
                    <div className="rounded-2xl bg-white/10 p-3"><Pill size={28} className="text-sky-mid" /></div>
                  </div>
                  <div className="mt-5 space-y-3">
                    {[
                      { slot: "Morning Packet", time: "8:00 AM", meds: "2 tablets", done: true, color: "bg-amber-300 text-amber-950" },
                      { slot: "Afternoon Packet", time: "2:00 PM", meds: "2 tablets", done: false, color: "bg-sky-mid text-navy" },
                      { slot: "Night Packet", time: "9:00 PM", meds: "2 tablets", done: false, color: "bg-indigo-200 text-indigo-950" },
                    ].map((p) => (
                      <div key={p.slot} className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.08] px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", p.color)}>{p.done ? <Check size={20} strokeWidth={3} /> : <Clock size={19} />}</span>
                          <div>
                            <p className="text-[0.98rem] font-bold">{p.slot}</p>
                            <p className="text-xs text-sky-mid">{p.time} · {p.meds}</p>
                          </div>
                        </div>
                        <span className={cn("rounded-full px-2.5 py-1 text-[0.68rem] font-extrabold", p.done ? "bg-mint text-green-dark" : "bg-white/10 text-sky-mid")}>{p.done ? "Taken" : "Upcoming"}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-mint-strong bg-mint p-3.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-green-dark"><ShieldCheck size={15} /> Prescription</div>
                    <p className="mt-1.5 text-base font-extrabold text-navy">Verified by pharmacist</p>
                  </div>
                  <div className="rounded-2xl border border-sky-mid bg-sky-soft p-3.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-navy-700"><Bell size={15} /> Caregiver</div>
                    <p className="mt-1.5 text-base font-extrabold text-navy">Aarav is notified</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. How MediPack Works */}
        <section id="how" className="scroll-mt-24 py-16 md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">How MediPack works</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.6rem]">Four simple steps to organized medicines</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">No confusing pill boxes. No guessing which tablet is for when. Just clear packets that follow your doctor&apos;s prescription.</p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="card relative p-6">
                    <span className="absolute right-5 top-4 text-4xl font-extrabold text-slate-100">0{index + 1}</span>
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-soft text-brand"><Icon size={25} /></span>
                    <h3 className="mt-5 text-lg font-extrabold text-navy">{step.title}</h3>
                    <p className="mt-2 text-[0.96rem] leading-relaxed text-slate-600">{step.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. Add Your Prescription */}
        <section id="prescription" className="scroll-mt-24 bg-[#f4f9fd] py-16 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 md:px-8 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Add your prescription</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.5rem]">Your doctor&apos;s prescription is the source of truth</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">Type each medicine exactly as it appears on your prescription. Add the strength, tablets per dose, timing, food instructions and doctor&apos;s name. Then upload a clear photo or PDF.</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                <CheckItem>Unlimited medicines on one profile</CheckItem>
                <CheckItem>Morning, afternoon and night timings</CheckItem>
                <CheckItem>Before or after food instructions</CheckItem>
                <CheckItem>Start and end dates for every medicine</CheckItem>
                <CheckItem>Prescription photo or PDF upload</CheckItem>
                <CheckItem>No medicine recommendations, ever</CheckItem>
              </ul>
              <div className="mt-7 rounded-2xl border border-sky-mid bg-white p-5">
                <p className="flex items-start gap-2.5 text-sm leading-relaxed text-navy-700">
                  <ShieldCheck size={20} className="mt-0.5 shrink-0 text-green" />
                  <span><strong>Healthcare safety first.</strong> MediPack does not recommend medicines, calculate treatment changes, or decide which medicines can be combined. Only a pharmacy professional can verify your prescription and prepare packets.</span>
                </p>
              </div>
              <Link href="/signup?role=customer" className="btn btn-navy mt-7 min-h-[52px] px-6">Add your prescription <ArrowRight size={18} /></Link>
            </div>

            <div className="relative">
              <div className="absolute -right-4 -top-4 h-28 w-28 rounded-3xl bg-mint-strong/70" aria-hidden="true" />
              <div className="card relative p-5 md:p-7">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-soft text-brand"><FileText size={22} /></span>
                    <div>
                      <p className="font-extrabold text-navy">Prescription upload</p>
                      <p className="text-xs text-slate-500">Private and only shared with your pharmacy</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-extrabold text-green-dark">Uploaded</span>
                </div>
                <div className="mt-5 rounded-2xl border-2 border-dashed border-sky-mid bg-[#f8fbff] p-6 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-brand shadow-sm"><Upload size={26} /></span>
                  <p className="mt-3 font-extrabold text-navy">Dr. Meera Iyer · Prescription</p>
                  <p className="mt-1 text-sm text-slate-500">Prescription.svg · Ready for pharmacist review</p>
                </div>
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                    <span className="text-sm font-bold text-slate-600">Telmisartan 40 mg</span>
                    <span className="text-sm font-extrabold text-navy">Morning · 8:00 AM</span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                    <span className="text-sm font-bold text-slate-600">Metformin 500 mg</span>
                    <span className="text-sm font-extrabold text-navy">Morning &amp; night</span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3">
                    <span className="text-sm font-bold text-slate-600">Atorvastatin 10 mg</span>
                    <span className="text-sm font-extrabold text-navy">Night · 9:00 PM</span>
                  </div>
                </div>
                <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-mint/70 px-4 py-3 text-sm font-semibold text-green-dark">
                  <BadgeCheck size={19} className="mt-0.5 shrink-0" /> A licensed pharmacist checks every item before packing.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Organize Your Daily Packets */}
        <section id="packets" className="scroll-mt-24 py-16 md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Organize your daily packets</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.6rem]">Morning, afternoon and night — clearly labelled</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">Every packet shows your name, date, packet number, each medicine and tablet count, scheduled time, food instructions, QR code and prescription status.</p>
            </div>
            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              <DesktopPacket slot="Morning" time="8:00 AM" meds={morningMeds} total={2} tone="morning" />
              <DesktopPacket slot="Afternoon" time="2:00 PM" meds={afternoonMeds} total={2} tone="afternoon" />
              <DesktopPacket slot="Night" time="9:00 PM" meds={nightMeds} total={2} tone="night" />
            </div>
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-sky-mid bg-sky-soft px-6 py-5 md:flex-row">
              <p className="text-[0.98rem] leading-relaxed text-navy-700"><strong>Scan. Check. Take with confidence.</strong> Each packet has its own QR code that opens a read-only verification page with the packet contents and expiry details.</p>
              <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-sm font-extrabold text-navy shadow-sm"><QrCode size={18} className="text-brand" /> Unique QR on every packet</span>
            </div>
          </div>
        </section>

        {/* 5. Verified Pharmacy Partners */}
        <section id="pharmacies" className="scroll-mt-24 bg-navy py-16 text-white md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-mid">Verified pharmacy partners</p>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight md:text-[2.6rem]">Licensed pharmacists prepare every packet</h2>
                <p className="mt-4 text-lg leading-relaxed text-sky-soft/85">Pharmacy partners register with their licence details. Administrators review and approve each pharmacy before it can receive orders, verify prescriptions or dispense medicines.</p>
                <ul className="mt-6 space-y-3">
                  {["Prescription reviewed by a registered pharmacist", "Batch number and expiry checked before packing", "Packet labels printed with QR codes and expiry", "Order status updated at each step"].map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[0.98rem] text-sky-soft/95">
                      <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-mint-strong" /> {item}
                    </li>
                  ))}
                </ul>
                <Link href="/signup?role=pharmacy" className="mt-7 inline-flex items-center gap-2 text-[0.98rem] font-extrabold text-mint-strong underline underline-offset-4 hover:text-white">Register your pharmacy <ArrowRight size={17} /></Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {pharmacies.map((pharmacy) => (
                  <div key={pharmacy.id} className="rounded-3xl border border-white/15 bg-white/[0.07] p-6 backdrop-blur">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-mint text-green-dark"><Stethoscope size={24} /></span>
                      <span className="rounded-full bg-mint/15 px-3 py-1 text-xs font-extrabold text-mint-strong">Approved partner</span>
                    </div>
                    <h3 className="mt-5 text-xl font-extrabold">{pharmacy.name}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-sky-soft/80"><MapPin size={15} /> {[pharmacy.city, pharmacy.state].filter(Boolean).join(", ") || "India"}</p>
                    <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/[0.07] px-3 py-2.5 text-sm font-semibold text-sky-soft"><BadgeCheck size={17} className="text-mint-strong" /> Licence checked by MediPack admin</div>
                  </div>
                ))}
                <div className="rounded-3xl border-2 border-dashed border-white/25 bg-white/[0.03] p-6">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-sky-mid"><Stethoscope size={24} /></span>
                  <h3 className="mt-5 text-xl font-extrabold">Your pharmacy here?</h3>
                  <p className="mt-2 text-sm leading-relaxed text-sky-soft/80">Join the MediPack partner network. Register, upload your licence and wait for approval.</p>
                  <Link href="/signup?role=pharmacy" className="btn btn-secondary mt-5 w-full">Register pharmacy</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Home Delivery */}
        <section id="delivery" className="scroll-mt-24 py-16 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 md:px-8 lg:grid-cols-2 lg:items-center">
            <div className="order-2 lg:order-1">
              <div className="card p-6 md:p-7">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500">Order tracking</p>
                    <p className="mt-1 text-xl font-extrabold text-navy">MP-2026-1021</p>
                  </div>
                  <span className="rounded-full bg-blue-100 px-3 py-1.5 text-xs font-extrabold text-blue-800">Out for delivery</span>
                </div>
                <div className="mt-6 rounded-2xl bg-navy p-5 text-white">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sky-mid"><Truck size={23} /></span>
                      <div>
                        <p className="font-extrabold">Ravi Kumar</p>
                        <p className="text-xs text-sky-mid">Delivery partner · +91 90000 11122</p>
                      </div>
                    </div>
                    <span className="text-right text-xs font-bold text-sky-mid">ETA<br /><span className="text-sm text-white">Today, 5:00 PM</span></span>
                  </div>
                </div>
                <ol className="mt-6 space-y-0">
                  {[
                    { label: "Order received", desc: "Payment confirmed", done: true },
                    { label: "Prescription verified", desc: "Checked by Sunrise Pharmacy", done: true },
                    { label: "Packaging in progress", desc: "Daily packets labelled with QR codes", done: true },
                    { label: "Ready for dispatch", desc: "Sealed and handed to delivery partner", done: true },
                    { label: "Out for delivery", desc: "Tracking MPTRK1021", done: true, current: true },
                    { label: "Delivered", desc: "Estimated today, 5:00 PM", done: false },
                  ].map((step, index, list) => (
                    <li key={step.label} className="flex gap-3.5">
                      <div className="flex flex-col items-center">
                        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold", step.done ? "bg-mint text-green-dark" : "bg-slate-100 text-slate-400", step.current && "ring-4 ring-sky-mid")}>{step.done ? <Check size={15} strokeWidth={3} /> : index + 1}</span>
                        {index < list.length - 1 && <span className={cn("my-1 h-6 w-0.5", step.done ? "bg-mint-strong" : "bg-slate-200")} />}
                      </div>
                      <div className="pb-4">
                        <p className={cn("text-[0.96rem] font-extrabold", step.done ? "text-navy" : "text-slate-400")}>{step.label}</p>
                        <p className="text-xs text-slate-500">{step.desc}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Home delivery</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.5rem]">From the pharmacy shelf to your doorstep</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">Your delivery address, partner details, tracking number and estimated delivery date are all in one place. Follow every step in real time and see your complete delivery history.</p>
              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                {[
                  { icon: MapPin, title: "Saved delivery address", text: "Change it before you place a new order." },
                  { icon: Truck, title: "Partner & tracking details", text: "Name, phone and tracking number once dispatched." },
                  { icon: CalendarDays, title: "Estimated delivery date", text: "Shown before payment and updated on dispatch." },
                  { icon: ClipboardList, title: "History & easy reorder", text: "Reorder a past plan in a few taps." },
                ].map(({ icon: Icon, title, text }) => (
                  <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-soft text-brand"><Icon size={20} /></span>
                    <h3 className="mt-3 font-extrabold text-navy">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 7. Subscription Plans */}
        <section id="plans" className="scroll-mt-24 bg-[#f4f9fd] py-16 md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Subscription plans</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.6rem]">Choose 30, 60 or 90 days of daily packets</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">Every plan includes three packet times a day where prescribed, QR-coded labels and prescription verification. You always see the full amount before you pay.</p>
            </div>
            <div className="mt-12 grid items-stretch gap-5 lg:grid-cols-3">
              {plans.map((plan) => (
                <div key={plan.days} className={cn("relative flex flex-col rounded-3xl border-2 bg-white p-7", plan.featured ? "border-brand shadow-[0_28px_60px_-30px_rgba(31,122,224,0.55)] lg:-translate-y-2" : "border-slate-200")}>
                  {plan.featured && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-brand px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm">Most popular</span>
                  )}
                  <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand">{plan.label}</p>
                  <div className="mt-4 flex items-end gap-2">
                    <span className="text-5xl font-extrabold tracking-tight text-navy">{plan.days}</span>
                    <span className="pb-1.5 text-lg font-bold text-slate-500">days</span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">Up to {plan.days} morning, afternoon and night packets, organized by date.</p>
                  <div className="mt-6 space-y-2.5 rounded-2xl bg-slate-50 p-4 text-sm">
                    <div className="flex items-center justify-between"><span className="text-slate-600">Packaging ({plan.days / 30} × 30 days)</span><span className="font-extrabold text-navy">₹{plan.packaging.toFixed(0)}</span></div>
                    <div className="flex items-center justify-between"><span className="text-slate-600">Home delivery</span><span className="font-extrabold text-green-dark">{plan.delivery === 0 ? "Free" : `₹${plan.delivery.toFixed(0)}`}</span></div>
                    <div className="border-t border-dashed border-slate-200 pt-2.5 text-xs text-slate-500">Medicine estimate: {settings.tablet_rate ? `₹${settings.tablet_rate}` : "a fixed rate"} per tablet, based on your prescription.</div>
                  </div>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    <CheckItem>Individually labelled daily packets</CheckItem>
                    <CheckItem>Unique QR code on every packet</CheckItem>
                    <CheckItem>Pharmacist prescription verification</CheckItem>
                    <CheckItem>Missed-dose &amp; refill reminders</CheckItem>
                    <CheckItem>Caregiver alerts when linked</CheckItem>
                  </ul>
                  <Link href="/signup?role=customer" className={cn("btn mt-7 min-h-[52px] w-full", plan.featured ? "btn-primary" : "btn-navy")}>Choose the {plan.days}-day plan <ArrowRight size={18} /></Link>
                </div>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-slate-500">Packaging and delivery charges are shown above. The medicine estimate depends on your prescribed tablets and appears in your order summary before payment.</p>
          </div>
        </section>

        {/* 8. Family and Caregiver Support */}
        <section id="family" className="scroll-mt-24 py-16 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-12 px-4 md:px-8 lg:grid-cols-[1fr_0.95fr] lg:items-center">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Family &amp; caregiver support</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.5rem]">Care from a distance, with the patient in control</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">A son or daughter living in another city can still help. The patient shares a private caregiver code. The caregiver then sees daily packets and gets an alert when a dose is not confirmed.</p>
              <div className="mt-7 space-y-4">
                {[
                  { icon: Users, title: "Simple caregiver linking", text: "The patient shares a caregiver code from Profile & Caregiver. No password sharing is needed." },
                  { icon: Bell, title: "Missed-dose alerts", text: "If a scheduled packet is not confirmed, the caregiver receives a alert with a safe next step." },
                  { icon: AlertTriangle, title: "No extra-dose advice", text: "Alerts never tell anyone to take an extra tablet. They ask you to follow the prescription or contact a healthcare professional." },
                ].map(({ icon: Icon, title, text }) => (
                  <div key={title} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-mint text-green-dark"><Icon size={22} /></span>
                    <div>
                      <h3 className="font-extrabold text-navy">{title}</h3>
                      <p className="mt-1 text-[0.95rem] leading-relaxed text-slate-600">{text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/signup?role=caregiver" className="btn btn-primary min-h-[50px] px-6">Create a caregiver account <ArrowRight size={18} /></Link>
                <Link href="/signup?role=customer" className="btn btn-secondary min-h-[50px] px-6">I am a patient</Link>
              </div>
            </div>
            <div className="relative">
              <div className="absolute -left-6 top-12 h-36 w-36 rounded-full bg-sky-mid/60 blur-2xl" aria-hidden="true" />
              <div className="card relative p-6 md:p-7">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy text-white"><Bell size={21} /></span>
                    <div>
                      <p className="font-extrabold text-navy">Caregiver alert</p>
                      <p className="text-xs text-slate-500">Aarav Sharma · just now</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-800">Missed dose</span>
                </div>
                <div className="mt-5 rounded-2xl border border-rose-100 bg-rose-50/70 p-5">
                  <p className="font-extrabold text-navy">Max Sharma · Night packet</p>
                  <p className="mt-1 text-sm text-slate-600">Yesterday · 9:00 PM</p>
                  <p className="mt-3 text-[0.96rem] leading-relaxed text-slate-700">We could not find a confirmation for this dose. <strong>Do not take an extra dose.</strong> Follow the prescription or contact a healthcare professional if you are unsure.</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <button type="button" disabled className="btn btn-secondary w-full opacity-70">Call Max</button>
                  <button type="button" disabled className="btn btn-primary w-full opacity-70">View packets</button>
                </div>
                <p className="mt-3 text-center text-xs text-slate-400">Preview of the caregiver alerts screen</p>
              </div>
            </div>
          </div>
        </section>

        {/* 9. FAQ */}
        <section id="faq" className="scroll-mt-24 bg-[#f4f9fd] py-16 md:py-24">
          <div className="mx-auto max-w-4xl px-4 md:px-8">
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Frequently asked questions</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.6rem]">Clear answers before you start</h2>
            </div>
            <div className="mt-10 space-y-3">
              {faqs.map((faq, index) => (
                <details key={faq.q} className="group card overflow-hidden" open={index === 0}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-5 text-left text-[1.02rem] font-extrabold text-navy md:px-6">
                    {faq.q}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-soft text-brand transition-transform group-open:rotate-180"><ChevronDown size={18} /></span>
                  </summary>
                  <div className="border-t border-slate-100 px-5 pb-5 pt-4 text-[0.98rem] leading-relaxed text-slate-600 md:px-6">{faq.a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Contact Us */}
        <section id="contact" className="scroll-mt-24 py-16 md:py-24">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 md:px-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand">Contact us</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-navy md:text-[2.6rem]">We are here to help</h2>
              <p className="mt-4 text-lg leading-relaxed text-slate-600">Questions about a plan, a packet or your account? Talk to our support team. For medical emergencies, call your doctor or go to the nearest hospital.</p>
              <div className="mt-7 space-y-4">
                <a href={`tel:${settings.support_phone.replace(/\s/g, "")}`} className="card flex items-center gap-4 p-5 transition hover:border-brand/40">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-soft text-brand"><Phone size={23} /></span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Call support</p>
                    <p className="mt-0.5 text-lg font-extrabold text-navy">{settings.support_phone}</p>
                    <p className="text-sm text-slate-500">{settings.support_hours}</p>
                  </div>
                </a>
                <a href={`mailto:${settings.support_email}`} className="card flex items-center gap-4 p-5 transition hover:border-brand/40">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mint text-green-dark"><Mail size={23} /></span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Email support</p>
                    <p className="mt-0.5 text-lg font-extrabold text-navy">{settings.support_email}</p>
                    <p className="text-sm text-slate-500">We reply within one working day.</p>
                  </div>
                </a>
                <div className="card flex items-center gap-4 p-5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Home size={23} /></span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Service area</p>
                    <p className="mt-0.5 text-lg font-extrabold text-navy">Mumbai &amp; Thane, Maharashtra</p>
                    <p className="text-sm text-slate-500">More cities are being added with approved pharmacy partners.</p>
                  </div>
                </div>
              </div>
            </div>
            <ContactForm status={params.contact} />
          </div>
        </section>
      </main>

      <footer className="bg-navy text-sky-soft/80">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:px-8 lg:grid-cols-[1.2fr_0.8fr_0.8fr_1fr]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-sky-soft/75">MediPack organizes prescribed medicines into labelled daily packets and connects patients with verified pharmacy partners for home delivery.</p>
            <p className="mt-4 text-xs leading-relaxed text-sky-soft/55">MediPack does not recommend medicines or change treatment. Always follow your doctor&apos;s prescription. In an emergency, contact your doctor or nearest hospital.</p>
          </div>
          <div>
            <p className="text-sm font-extrabold uppercase tracking-wider text-white">Patients</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/signup?role=customer" className="hover:text-white">Create an account</Link></li>
              <li><Link href="/login" className="hover:text-white">Patient dashboard</Link></li>
              <li><a href="#how" className="hover:text-white">How MediPack works</a></li>
              <li><a href="#plans" className="hover:text-white">Subscription plans</a></li>
              <li><Link href="/verify" className="hover:text-white">Verify a packet QR</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-extrabold uppercase tracking-wider text-white">Partners</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/signup?role=pharmacy" className="hover:text-white">Register a pharmacy</Link></li>
              <li><Link href="/signup?role=caregiver" className="hover:text-white">Caregiver account</Link></li>
              <li><a href="#pharmacies" className="hover:text-white">Pharmacy network</a></li>
              <li><a href="#delivery" className="hover:text-white">Home delivery</a></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-extrabold uppercase tracking-wider text-white">Get help</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href={`tel:${settings.support_phone.replace(/\s/g, "")}`} className="hover:text-white">{settings.support_phone}</a></li>
              <li><a href={`mailto:${settings.support_email}`} className="hover:text-white">{settings.support_email}</a></li>
              <li><a href="#faq" className="hover:text-white">Frequently asked questions</a></li>
              <li><a href="#contact" className="hover:text-white">Contact us</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-sky-soft/55 md:flex-row md:px-8">
            <p>© {todayYear()} MediPack. Demo application for a smart medicine management and home delivery platform.</p>
            <p className="inline-flex items-center gap-1.5"><Sparkles size={13} /> Built for safer, simpler medicine routines.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function todayYear() {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date());
}
