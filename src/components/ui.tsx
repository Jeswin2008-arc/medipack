import type { ReactNode } from "react";
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, cn } from "@/lib/format";

export function Badge({ children, tone = "bg-sky-soft text-navy-700", className }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap", tone, className)}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={ORDER_STATUS_TONE[status] ?? "bg-slate-100 text-slate-700"}>{ORDER_STATUS_LABEL[status] ?? status.replaceAll("_", " ")}</Badge>;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        {eyebrow && <p className="mb-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-brand">{eyebrow}</p>}
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-navy md:text-[2.1rem]">{title}</h1>
        {subtitle && <p className="mt-2 text-[1.02rem] leading-relaxed text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "bg-sky-soft text-brand",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: string;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-500">{label}</p>
          <p className="mt-1.5 text-[1.85rem] font-extrabold leading-none tracking-tight text-navy">{value}</p>
        </div>
        {icon && <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl", tone)}>{icon}</span>}
      </div>
      {hint && <p className="mt-3 text-sm leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center">
      {icon && <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">{icon}</div>}
      <h3 className="text-lg font-extrabold text-navy">{title}</h3>
      <p className="mt-1.5 max-w-md text-[0.97rem] leading-relaxed text-slate-600">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "success" | "warning" | "danger" | "safety";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    info: "border-sky-mid bg-sky-soft text-navy-700",
    success: "border-mint-strong bg-mint text-green-dark",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    danger: "border-rose-200 bg-rose-50 text-rose-900",
    safety: "border-brand/20 bg-[#f0f7ff] text-navy-700",
  };
  return <div className={cn("rounded-2xl border px-4 py-3 text-sm leading-relaxed", tones[tone], className)}>{children}</div>;
}

export function SafetyNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-mint-strong bg-mint/70 px-4 py-3 text-sm leading-relaxed text-green-dark", className)}>
      {children}
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{hint}</p>}
    </div>
  );
}
