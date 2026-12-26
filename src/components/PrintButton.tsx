"use client";

import { Printer } from "lucide-react";

export function PrintButton({ label = "Print this page" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary min-h-[46px] no-print">
      <Printer size={18} /> {label}
    </button>
  );
}
