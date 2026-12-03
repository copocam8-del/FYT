import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { getPortalReceipt } from "@/server/modules/portal/service";
import { PrintButton } from "@/components/ui/print-button";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Comprobante" };

export default async function MemberReceiptPage({ params }: PageProps<"/socio/pagos/[id]">) {
  const ctx = await requireMember();
  const { id } = await params;
  const p = await getPortalReceipt(ctx, id);
  if (!p) notFound();
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, ctx.settings.currency);
  return (
    <>
      <Link href="/socio/pagos" className="no-print mb-3 inline-flex items-center gap-1 text-sm text-zinc-600">
        <ArrowLeft className="size-4" /> Pagos
      </Link>
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <p className="font-display text-lg font-bold">{ctx.tenantName}</p>
        <p className="text-xs text-zinc-500">Comprobante de pago #{String(p.receiptNumber).padStart(6, "0")}</p>
        <p className="text-xs text-zinc-500">{formatDateTime(p.paidAt, ctx.settings.timezone)}</p>
        {p.status === "VOIDED" && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-center text-sm font-bold text-red-700">ANULADO</p>}
        <ul className="mt-4 space-y-1 text-sm">
          {p.allocations.length ? (
            p.allocations.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 border-b border-dashed border-zinc-200 py-1.5">
                <span>{a.charge.description}</span>
                <span className="tabular">{money(a.amount)}</span>
              </li>
            ))
          ) : (
            <li className="text-zinc-500">Pago a cuenta</li>
          )}
        </ul>
        <div className="mt-4 flex items-end justify-between">
          <span className="text-sm text-zinc-500">{p.method.name}</span>
          <span className="tabular font-display text-2xl font-bold">{money(p.amount)}</span>
        </div>
        <p className="mt-4 text-center text-[11px] text-zinc-400">Comprobante interno. No válido como factura.</p>
      </div>
      <div className="mt-4 flex justify-center">
        <PrintButton label="Guardar / imprimir" />
      </div>
    </>
  );
}
