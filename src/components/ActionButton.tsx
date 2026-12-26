"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiPost, errorMessage } from "@/lib/client";

export function ActionButton({
  action,
  payload,
  children,
  busyText = "Working…",
  className = "btn btn-primary",
  confirmText,
  onDone,
  refresh = true,
}: {
  action: string;
  payload: Record<string, unknown>;
  children: ReactNode;
  busyText?: string;
  className?: string;
  confirmText?: string;
  onDone?: () => void;
  refresh?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    try {
      await apiPost(action, payload);
      onDone?.();
      if (refresh) router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={className} onClick={run} disabled={busy}>
        {busy ? busyText : children}
      </button>
      {error && <span className="max-w-xs text-xs font-semibold leading-snug text-rose-700">{error}</span>}
    </span>
  );
}
