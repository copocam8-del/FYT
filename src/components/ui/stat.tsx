import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Indicador del dashboard. Si tiene href, es clicable y abre el listado correspondiente. */
export function Stat({ label, value, hint, href, tone, icon }: { label: string; value: ReactNode; hint?: ReactNode; href?: string; tone?: "warning" | "danger" | "good"; icon?: ReactNode }) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
        {icon && <span className="text-zinc-400">{icon}</span>}
      </div>
      <div
        className={cn(
          "tabular mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-[26px]",
          tone === "danger" ? "text-red-600" : tone === "warning" ? "text-amber-600" : tone === "good" ? "text-emerald-600" : "text-zinc-900",
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-zinc-500">{hint}</div>}
    </>
  );
  const cls = "block rounded-xl border border-zinc-200 bg-white p-4 shadow-sm";
  return href ? (
    <Link href={href} className={cn(cls, "transition hover:border-accent hover:shadow-md")}>
      {content}
    </Link>
  ) : (
    <div className={cls}>{content}</div>
  );
}
