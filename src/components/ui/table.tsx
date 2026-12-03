import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Tabla responsive: en escritorio es una tabla; en celular cada fila se muestra como tarjeta.
 * Cada <Td> lleva `label` (se muestra como título en la tarjeta). La celda principal usa `main`.
 */
export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="md:overflow-x-auto">
      <table className={cn("rtable w-full text-left text-sm", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-500", className)} {...props} />;
}

export function Tr({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("md:hover:bg-zinc-50", className)} {...props} />;
}

export function Td({ label, main, className, ...props }: ComponentProps<"td"> & { label?: string; main?: boolean }) {
  return <td data-label={label} className={cn("border-b border-zinc-100 px-4 py-3 align-middle", main && "rtable-main", className)} {...props} />;
}
