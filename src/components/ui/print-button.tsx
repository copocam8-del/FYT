"use client";

import { Printer } from "lucide-react";
import { Button } from "./button";

export function PrintButton({ label = "Imprimir" }: { label?: string }) {
  return (
    <Button onClick={() => window.print()} className="no-print">
      <Printer className="size-4" /> {label}
    </Button>
  );
}
