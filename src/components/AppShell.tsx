"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Accessibility,
  Bell,
  Building2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareWarning,
  PackageCheck,
  Pill,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "./Logo";
import { authPost } from "@/lib/client";
import { cn, dateLabel, todayIST } from "@/lib/format";
import type { Role, SessionUser } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV: Record<Role, NavItem[]> = {
  customer: [
    { href: "/customer", label: "Overview", icon: LayoutDashboard },
    { href: "/customer/medicines", label: "My Medicines", icon: Pill },
    { href: "/customer/packets", label: "Daily Packets", icon: PackageCheck },
    { href: "/customer/orders", label: "Plans & Orders", icon: ClipboardList },
    { href: "/customer/deliveries", label: "Deliveries", icon: Truck },
    { href: "/customer/profile", label: "Profile & Caregiver", icon: UserRound },
    { href: "/customer/support", label: "Help & Support", icon: LifeBuoy },
  ],
  caregiver: [
    { href: "/caregiver", label: "Family Overview", icon: LayoutDashboard },
    { href: "/caregiver/alerts", label: "Alerts & Notifications", icon: Bell },
    { href: "/caregiver/profile", label: "My Profile", icon: UserRound },
  ],
  pharmacy: [
    { href: "/pharmacy", label: "Overview", icon: LayoutDashboard },
    { href: "/pharmacy/orders", label: "Customer Orders", icon: ClipboardList },
    { href: "/pharmacy/profile", label: "Pharmacy & Licence", icon: Store },
  ],
  admin: [
    { href: "/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/customers", label: "Customers", icon: Users },
    { href: "/admin/pharmacies", label: "Pharmacies", icon: Building2 },
    { href: "/admin/orders", label: "Orders & Prescriptions", icon: ClipboardList },
    { href: "/admin/subscriptions", label: "Subscriptions & Payments", icon: CreditCard },
    { href: "/admin/deliveries", label: "Deliveries", icon: Truck },
    { href: "/admin/complaints", label: "Complaints", icon: MessageSquareWarning },
    { href: "/admin/settings", label: "Settings & Reports", icon: Settings },
  ],
};

const ROLE_LABEL: Record<Role, string> = {
  customer: "Patient",
  caregiver: "Family / Caregiver",
  pharmacy: "Pharmacy Partner",
  admin: "Administrator",
};

const NOTIFY_HREF: Record<Role, string> = {
  customer: "/customer/packets",
  caregiver: "/caregiver/alerts",
  pharmacy: "/pharmacy",
  admin: "/admin/complaints",
};

const PREFS_EVENT = "medipack-prefs-change";

type TextSize = "standard" | "large" | "xlarge";

function subscribePrefs(callback: () => void) {
  window.addEventListener(PREFS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(PREFS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getTextSnapshot(): TextSize {
  const value = document.documentElement.getAttribute("data-text");
  return value === "large" || value === "xlarge" ? value : "standard";
}

function getServerTextSnapshot(): TextSize {
  return "standard";
}

function getContrastSnapshot() {
  return document.documentElement.getAttribute("data-contrast") === "true";
}

function getMotionSnapshot() {
  return document.documentElement.getAttribute("data-motion") === "reduced";
}

function getServerFalse() {
  return false;
}

function writePref(name: "data-text" | "data-contrast" | "data-motion", value: string | null, storageKey: string, storageValue: string) {
  const root = document.documentElement;
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
  try {
    localStorage.setItem(storageKey, storageValue);
  } catch {}
  window.dispatchEvent(new Event(PREFS_EVENT));
}

function writeTextSize(size: TextSize) {
  writePref("data-text", size === "standard" ? null : size, "mp_text", size);
}

function writeContrast(value: boolean) {
  writePref("data-contrast", value ? "true" : null, "mp_contrast", String(value));
}

function writeMotion(value: boolean) {
  writePref("data-motion", value ? "reduced" : null, "mp_motion", value ? "reduced" : "normal");
}

export function AppShell({ user, unreadCount = 0, children }: { user: SessionUser; unreadCount?: number; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openFor, setOpenFor] = useState<string | null>(null);
  const [a11yFor, setA11yFor] = useState<string | null>(null);
  const textSize = useSyncExternalStore(subscribePrefs, getTextSnapshot, getServerTextSnapshot);
  const contrast = useSyncExternalStore(subscribePrefs, getContrastSnapshot, getServerFalse);
  const reducedMotion = useSyncExternalStore(subscribePrefs, getMotionSnapshot, getServerFalse);
  const open = openFor === pathname;
  const a11yOpen = a11yFor === pathname;
  const items = NAV[user.role];

  function setOpen(next: boolean) {
    setOpenFor(next ? pathname : null);
  }

  function toggleA11y() {
    setA11yFor((prev) => (prev === pathname ? null : pathname));
  }

  function applyText(size: TextSize) {
    writeTextSize(size);
  }

  function applyContrast(value: boolean) {
    writeContrast(value);
  }

  function applyMotion(value: boolean) {
    writeMotion(value);
  }

  async function signOut() {
    try {
      await authPost("logout");
    } catch {}
    router.replace("/login");
    router.refresh();
  }

  const isActive = (href: string) => (href === `/${user.role}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

  const sidebar = (
    <div className="flex h-full flex-col bg-navy text-white">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Logo href={`/${user.role}`} light />
        <button type="button" onClick={() => setOpen(false)} className="rounded-xl p-2 text-sky-mid hover:bg-white/10 lg:hidden" aria-label="Close navigation">
          <X size={22} />
        </button>
      </div>
      <div className="mx-5 mb-4 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3">
        <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-sky-mid">Signed in as</p>
        <p className="mt-1 truncate text-[1.02rem] font-bold text-white">{user.full_name}</p>
        <p className="text-xs text-sky-mid/80">{ROLE_LABEL[user.role]}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-[0.98rem] font-semibold transition-colors",
                active ? "bg-white text-navy shadow-sm" : "text-sky-soft/90 hover:bg-white/10 hover:text-white",
              )}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} className={active ? "text-brand" : "text-sky-mid"} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <Link href="/" className="mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-sky-mid hover:bg-white/10 hover:text-white">
          <ShieldCheck size={17} /> Public website
        </Link>
        <button type="button" onClick={signOut} className="flex w-full min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-[0.96rem] font-bold text-white/90 hover:bg-white/10">
          <LogOut size={19} /> Secure logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas lg:flex">
      <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-navy/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Close navigation overlay" />
          <aside className="absolute inset-y-0 left-0 w-[290px] max-w-[86vw] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
          <div className="flex h-[68px] items-center justify-between gap-3 px-4 md:px-8">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setOpen(true)} className="rounded-xl border border-slate-200 bg-white p-2.5 text-navy lg:hidden" aria-label="Open navigation">
                <Menu size={22} />
              </button>
              <div className="lg:hidden">
                <Logo href={`/${user.role}`} compact />
              </div>
              <div className="hidden lg:block">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Today</p>
                <p className="text-[0.98rem] font-bold text-navy">{dateLabel(todayIST())} · IST</p>
              </div>
            </div>

            <div className="flex items-center gap-2 md:gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={toggleA11y}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-navy hover:border-brand/40 hover:bg-sky-soft"
                  aria-expanded={a11yOpen}
                  aria-label="Accessibility settings"
                >
                  <Accessibility size={20} />
                  <span className="hidden sm:inline">Display</span>
                </button>
                {a11yOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-[290px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
                    <p className="text-sm font-extrabold text-navy">Accessibility settings</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">Make MediPack easier to read and use.</p>
                    <div className="mt-4">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Text size</p>
                      <div className="grid grid-cols-3 gap-2">
                        {(["standard", "large", "xlarge"] as const).map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={() => applyText(size)}
                            className={cn("rounded-xl border-2 px-2 py-2 text-sm font-bold", textSize === size ? "border-brand bg-sky-soft text-navy" : "border-slate-200 text-slate-600 hover:bg-slate-50")}
                            aria-pressed={textSize === size}
                          >
                            {size === "standard" ? "A" : size === "large" ? "A+" : "A++"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-navy">High contrast</span>
                      <button type="button" onClick={() => applyContrast(!contrast)} className={cn("rounded-full px-3 py-1.5 text-xs font-extrabold", contrast ? "bg-green text-white" : "bg-slate-100 text-slate-600")} aria-pressed={contrast}>
                        {contrast ? "On" : "Off"}
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-navy">Reduce motion</span>
                      <button type="button" onClick={() => applyMotion(!reducedMotion)} className={cn("rounded-full px-3 py-1.5 text-xs font-extrabold", reducedMotion ? "bg-green text-white" : "bg-slate-100 text-slate-600")} aria-pressed={reducedMotion}>
                        {reducedMotion ? "On" : "Off"}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <Link href={NOTIFY_HREF[user.role]} className="relative flex h-11 w-11 items-center justify-center rounded-xl border-2 border-slate-200 bg-white text-navy hover:border-brand/40 hover:bg-sky-soft" aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}>
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[0.68rem] font-extrabold text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>
                )}
              </Link>

              <div className="hidden items-center gap-2.5 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-3 md:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-sm font-extrabold text-white">{user.full_name.charAt(0).toUpperCase()}</span>
                <span className="max-w-[150px] truncate text-sm font-bold text-navy">{user.full_name}</span>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
