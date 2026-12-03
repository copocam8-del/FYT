import type { ReactNode } from "react";

export function PortalTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      {subtitle && <p className="text-sm text-zinc-500">{subtitle}</p>}
    </div>
  );
}

export function PortalCard({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-zinc-200 bg-white shadow-sm ${className ?? ""}`}>
      {title && <h2 className="border-b border-zinc-100 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">{title}</h2>}
      {children}
    </section>
  );
}

export function PortalEmpty({ text }: { text: string }) {
  return <p className="px-4 py-6 text-center text-sm text-zinc-500">{text}</p>;
}
