import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "green" | "yellow" | "red" | "gray" | "blue" | "accent";

const tones: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  yellow: "bg-amber-50 text-amber-800 ring-amber-600/25",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  gray: "bg-zinc-100 text-zinc-700 ring-zinc-500/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  accent: "bg-accent-soft text-zinc-900 ring-accent/40",
};

export function Badge({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone], className)}>
      {children}
    </span>
  );
}

const dot: Record<"green" | "yellow" | "red", string> = {
  green: "bg-emerald-500",
  yellow: "bg-amber-400",
  red: "bg-red-500",
};

/** Indicador de semáforo (verde / amarillo / rojo). */
export function StatusBadge({ color, label }: { color: "green" | "yellow" | "red"; label: string }) {
  return (
    <Badge tone={color}>
      <span className={cn("size-1.5 rounded-full", dot[color])} aria-hidden />
      {label}
    </Badge>
  );
}
