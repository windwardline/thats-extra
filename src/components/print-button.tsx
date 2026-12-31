"use client";

import { Printer } from "lucide-react";
import { buttonGhost } from "@/components/ui";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`print-hidden ${buttonGhost} min-h-11 px-4 text-sm font-semibold`}
    >
      <Printer className="size-4" aria-hidden />
      Print or save PDF
    </button>
  );
}
