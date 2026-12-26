"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, Phone, Search, ShieldCheck, Stethoscope, UserRound, Users } from "lucide-react";
import { authPost, errorMessage } from "@/lib/client";

const inputClass = "input";

function Alert({ message, tone = "error" }: { message: string; tone?: "error" | "success" | "info" }) {
  if (!message) return null;
  const tones = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-mint-strong bg-mint text-green-dark",
    info: "border-sky-mid bg-sky-soft text-navy-700",
  };
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm font-semibold leading-relaxed ${tones[tone]}`}>{message}</div>;
}

function PasswordInput({ id, value, onChange, placeholder, autoComplete }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input id={id} type={show ? "text" : "password"} className={`${inputClass} pl-10 pr-12`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} required />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={show ? "Hide password" : "Show password"}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

const DEMO_ACCOUNTS = [
  { role: "Patient", name: "Max Sharma", email: "max@medipack.demo", note: "Active plan, daily packets, caregiver linked" },
  { role: "Family / Caregiver", name: "Aarav Sharma", email: "caregiver@medipack.demo", note: "Linked to Max, one missed-dose alert" },
  { role: "Pharmacy Partner", name: "Sunrise Pharmacy", email: "pharmacy@medipack.demo", note: "Approved. Has one order waiting for review" },
  { role: "Administrator", name: "Platform Admin", email: "admin@medipack.demo", note: "Full platform oversight and settings" },
  { role: "Pending Pharmacy", name: "CarePlus Chemists", email: "careplus@medipack.demo", note: "Waiting for licence approval" },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function login(emailValue: string, passwordValue: string, source: string) {
    setBusy(source);
    setError("");
    try {
      await authPost("login", { email: emailValue, password: passwordValue });
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setBusy("");
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    login(email, password, "form");
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card space-y-4 p-6 md:p-7" noValidate>
        <Alert message={error} />
        <div>
          <label className="label" htmlFor="login-email">Email address</label>
          <div className="relative">
            <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="login-email" type="email" className={`${inputClass} pl-10`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label className="label" htmlFor="login-password">Password</label>
            <Link href="/forgot-password" className="mb-1.5 text-sm font-bold text-brand hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput id="login-password" value={password} onChange={setPassword} placeholder="Enter your password" autoComplete="current-password" />
        </div>
        <button type="submit" className="btn btn-primary min-h-[52px] w-full text-[1.02rem]" disabled={busy !== ""}>
          {busy === "form" ? "Logging in…" : "Log in securely"} {busy !== "form" && <ArrowRight size={18} />}
        </button>
        <p className="text-center text-sm text-slate-600">New to MediPack? <Link href="/signup" className="link">Create an account</Link></p>
      </form>

      <div>
        <div className="mb-3 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">Demo accounts · password Demo@123</span>
          <span className="h-px flex-1 bg-slate-200" />
        </div>
        <div className="space-y-2.5">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              disabled={busy !== ""}
              onClick={() => {
                setEmail(account.email);
                setPassword("Demo@123");
                void login(account.email, "Demo@123", account.email);
              }}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-left transition hover:border-brand/50 hover:bg-sky-soft disabled:opacity-60"
            >
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-navy">{account.role} <span className="font-semibold text-slate-500">· {account.name}</span></span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">{account.email} · {account.note}</span>
              </span>
              <span className="shrink-0 text-xs font-extrabold text-brand">{busy === account.email ? "Logging in…" : "Use account"}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">These demo accounts are for this demonstration only. Do not enter real medical information.</p>
      </div>
    </div>
  );
}

type SignupRole = "customer" | "caregiver" | "pharmacy";

export function SignupForm({ initialRole = "customer" }: { initialRole?: string }) {
  const router = useRouter();
  const startRole: SignupRole = initialRole === "pharmacy" || initialRole === "caregiver" ? initialRole : "customer";
  const [role, setRole] = useState<SignupRole>(startRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pharmacyName, setPharmacyName] = useState("");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await authPost("signup", { role, fullName, email, phone, password, pharmacyName, licenceNumber });
      if (role === "pharmacy") router.replace("/pharmacy/profile?new=1");
      else router.replace(`/${role === "customer" ? "customer" : "caregiver"}`);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const roles: { id: SignupRole; label: string; icon: typeof UserRound }[] = [
    { id: "customer", label: "Patient", icon: UserRound },
    { id: "caregiver", label: "Family / Caregiver", icon: Users },
    { id: "pharmacy", label: "Pharmacy Partner", icon: Stethoscope },
  ];

  return (
    <form onSubmit={submit} className="card space-y-5 p-6 md:p-7" noValidate>
      <Alert message={error} />
      <div>
        <p className="label">I am signing up as</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {roles.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setRole(id)}
              aria-pressed={role === id}
              className={`flex min-h-[58px] items-center gap-2.5 rounded-2xl border-2 px-3.5 py-3 text-left text-sm font-extrabold transition ${role === id ? "border-brand bg-sky-soft text-navy" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
            >
              <Icon size={19} className={role === id ? "text-brand" : "text-slate-400"} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {role === "pharmacy" && (
        <div className="grid gap-4 rounded-2xl border border-sky-mid bg-sky-soft/60 p-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="signup-pharmacy">Pharmacy name</label>
            <input id="signup-pharmacy" className="input" value={pharmacyName} onChange={(e) => setPharmacyName(e.target.value)} placeholder="e.g. Sunrise Pharmacy" required />
          </div>
          <div>
            <label className="label" htmlFor="signup-licence">Pharmacy licence number</label>
            <input id="signup-licence" className="input uppercase" value={licenceNumber} onChange={(e) => setLicenceNumber(e.target.value.toUpperCase())} placeholder="e.g. MH-RET-2026-12345" required />
          </div>
          <p className="text-xs leading-relaxed text-slate-600 sm:col-span-2">After sign-up you will upload a copy of your licence. An administrator must approve your pharmacy before it can receive orders. You can log in while approval is pending.</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="signup-name">{role === "pharmacy" ? "Owner / pharmacist name" : "Full name"}</label>
          <input id="signup-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" autoComplete="name" required />
        </div>
        <div>
          <label className="label" htmlFor="signup-phone">Contact number</label>
          <div className="relative">
            <Phone size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input id="signup-phone" type="tel" className={`${inputClass} pl-10`} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" autoComplete="tel" />
          </div>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="signup-email">Email address</label>
        <div className="relative">
          <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="signup-email" type="email" className={`${inputClass} pl-10`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="signup-password">Create password</label>
          <PasswordInput id="signup-password" value={password} onChange={setPassword} placeholder="At least 8 characters" autoComplete="new-password" />
        </div>
        <div>
          <label className="label" htmlFor="signup-confirm">Confirm password</label>
          <PasswordInput id="signup-confirm" value={confirm} onChange={setConfirm} placeholder="Type it again" autoComplete="new-password" />
        </div>
      </div>
      <p className="-mt-2 text-xs leading-relaxed text-slate-500">Use at least 8 characters with a letter and a number. Do not reuse a password from another site.</p>
      <button type="submit" className="btn btn-primary min-h-[52px] w-full text-[1.02rem]" disabled={busy}>
        {busy ? "Creating your account…" : role === "pharmacy" ? "Register my pharmacy" : "Create my account"} {!busy && <ArrowRight size={18} />}
      </button>
      <p className="text-center text-sm text-slate-600">Already have an account? <Link href="/login" className="link">Log in</Link></p>
      {role === "pharmacy" && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-green" /> Licence details are reviewed by a MediPack administrator. Providing false licence details is not allowed.</p>
      )}
    </form>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resetUrl, setResetUrl] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    setResetUrl(null);
    try {
      const data = await authPost<{ message: string; resetUrl: string | null }>("forgot", { email });
      setMessage(data.message);
      setResetUrl(data.resetUrl);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6 md:p-7">
      <Alert message={error} />
      <Alert message={message} tone="success" />
      {resetUrl && (
        <div className="rounded-2xl border border-sky-mid bg-sky-soft p-4">
          <p className="text-sm font-extrabold text-navy">Demo reset link</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">No email provider is connected in this demo, so the one-time link is shown here. In production, send it by email.</p>
          <Link href={resetUrl} className="btn btn-primary mt-3 w-full">Open reset password page <KeyRound size={17} /></Link>
        </div>
      )}
      <div>
        <label className="label" htmlFor="forgot-email">Email address</label>
        <div className="relative">
          <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="forgot-email" type="email" className={`${inputClass} pl-10`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
        </div>
      </div>
      <button type="submit" className="btn btn-primary min-h-[50px] w-full" disabled={busy}>{busy ? "Preparing your reset link…" : "Send reset link"}</button>
      <p className="text-center text-sm text-slate-600"><Link href="/login" className="link">Back to login</Link></p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const data = await authPost<{ message: string }>("reset", { token, password });
      setDone(data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="card space-y-4 p-6">
        <Alert message="This reset link is missing its token. Please request a new link." />
        <Link href="/forgot-password" className="btn btn-primary w-full">Request a new link</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="card space-y-4 p-6">
        <Alert message={done} tone="success" />
        <p className="text-sm leading-relaxed text-slate-600">For your security, all other sessions were signed out.</p>
        <Link href="/login" className="btn btn-primary min-h-[50px] w-full">Go to login <ArrowRight size={18} /></Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6 md:p-7">
      <Alert message={error} />
      <div>
        <label className="label" htmlFor="reset-password">New password</label>
        <PasswordInput id="reset-password" value={password} onChange={setPassword} placeholder="At least 8 characters" autoComplete="new-password" />
      </div>
      <div>
        <label className="label" htmlFor="reset-confirm">Confirm new password</label>
        <PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} placeholder="Type it again" autoComplete="new-password" />
      </div>
      <p className="text-xs leading-relaxed text-slate-500">Use at least 8 characters with a letter and a number.</p>
      <button type="submit" className="btn btn-primary min-h-[50px] w-full" disabled={busy}>{busy ? "Saving your new password…" : "Save new password"}</button>
    </form>
  );
}

export function VerifyLookup() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const clean = code.trim();
    if (!clean) return;
    const token = clean.includes("/verify/") ? clean.split("/verify/")[1].split(/[?#]/)[0] : clean;
    router.push(`/verify/${encodeURIComponent(token)}`);
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6 md:p-7">
      <div>
        <label className="label" htmlFor="verify-code">Packet QR code or link</label>
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input id="verify-code" className="input pl-10" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste the code printed under the QR" />
        </div>
      </div>
      <button type="submit" className="btn btn-primary min-h-[50px] w-full">Verify packet</button>
      <p className="text-center text-sm text-slate-600">Or scan the QR code on the packet with your phone camera.</p>
    </form>
  );
}
