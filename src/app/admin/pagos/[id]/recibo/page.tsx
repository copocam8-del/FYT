import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { PrintButton } from "@/components/ui/print-button";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Recibo" };

/** Recibo imprimible / guardable como PDF desde el navegador. No es una factura fiscal. */
export default async function ReceiptPage({ params }: PageProps<"/admin/pagos/[id]/recibo">) {
  const ctx = await requireStaff("payments.view");
  const { id } = await params;
  const p = await ctx.db.payment.findUnique({
    where: { id },
    include: { member: true, method: true, allocations: { include: { charge: true } } },
  });
  if (!p) notFound();
  const s = ctx.settings;
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, s.currency);
  return (
    <>
      <div className="no-print">
        <PageHeader title={`Recibo #${p.receiptNumber}`} back={{ href: `/admin/socios/${p.memberId}?tab=cuenta`, label: "Cuenta del socio" }} actions={<PrintButton label="Imprimir / PDF" />} />
      </div>
      <div className="mx-auto max-w-xl rounded-xl border border-zinc-200 bg-white p-8 shadow-sm print:border-0 print:shadow-none">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4">
          <div>
            <p className="font-display text-xl font-bold">{ctx.tenantName}</p>
            {s.businessName && <p className="text-sm text-zinc-600">{s.businessName}</p>}
            {s.taxId && <p className="text-sm text-zinc-600">CUIT {s.taxId}</p>}
            {s.address && <p className="text-sm text-zinc-600">{s.address}</p>}
            {s.phone && <p className="text-sm text-zinc-600">{s.phone}</p>}
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-zinc-500">Recibo</p>
            <p className="tabular font-display text-2xl font-bold">#{String(p.receiptNumber).padStart(6, "0")}</p>
            <p className="text-sm text-zinc-600">{formatDateTime(p.paidAt, s.timezone)}</p>
          </div>
        </div>
        {p.status === "VOIDED" && <p className="mt-4 rounded bg-red-50 px-3 py-2 text-center font-bold text-red-700">ANULADO — {p.voidReason}</p>}
        <div className="py-4 text-sm">
          <p>
            Recibimos de <strong>{p.member.firstName} {p.member.lastName}</strong> (DNI {p.member.dni}, socio N.º {p.member.number})
          </p>
          <p className="mt-1">
            la suma de <strong>{money(p.amount)}</strong> en concepto de:
          </p>
          <ul className="mt-2 space-y-1">
            {p.allocations.length ? (
              p.allocations.map((a) => (
                <li key={a.id} className="flex justify-between border-b border-dashed border-zinc-200 py-1">
                  <span>{a.charge.description}</span>
                  <span className="tabular">{money(a.amount)}</span>
                </li>
              ))
            ) : (
              <li className="text-zinc-500">Pago a cuenta (saldo a favor)</li>
            )}
          </ul>
          <p className="mt-3 text-zinc-600">
            Medio de pago: {p.method.name}
            {p.reference ? ` · Ref.: ${p.reference}` : ""}
          </p>
        </div>
        <div className="flex items-center justify-between border-t border-zinc-200 pt-4">
          <span className="text-sm text-zinc-500">Total</span>
          <span className="tabular font-display text-2xl font-bold">{money(p.amount)}</span>
        </div>
        <p className="mt-6 text-center text-xs text-zinc-400">Comprobante interno de pago. No válido como factura.</p>
      </div>
    </>
  );
}
