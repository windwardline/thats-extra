"use client";

import { Printer } from "lucide-react";
import { buttonGhost } from "@/components/ui";

export function PrintButton({ disabled }: { disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => window.print()}
      className={`print-hidden ${buttonGhost} min-h-11 px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <Printer className="size-4" aria-hidden />
      Print or save PDF
    </button>
  );
}
