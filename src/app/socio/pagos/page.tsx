import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { getPortalPayments } from "@/server/modules/portal/service";
import { PortalCard, PortalEmpty, PortalTitle } from "@/components/portal/section";
import { Badge } from "@/components/ui/badge";
import { calendarDateInTz, formatDate } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Pagos" };

export default async function MemberPaymentsPage() {
  const ctx = await requireMember();
  const { payments, pending, account, today } = await getPortalPayments(ctx);
  const money = (c: number) => formatMoney(c / 100, ctx.settings.currency);

  return (
    <>
      <PortalTitle title="Pagos" />
      <section className={cn("mb-4 rounded-2xl p-4 text-white shadow-sm", account.overdueCents > 0 ? "bg-red-600" : account.balanceCents > 0 ? "bg-zinc-800" : "bg-emerald-600")}>
        <p className="text-sm opacity-80">{account.balanceCents > 0 ? "Saldo pendiente" : account.balanceCents < 0 ? "Saldo a favor" : "Estás al día"}</p>
        <p className="tabular font-display text-3xl font-bold">{money(Math.abs(account.balanceCents))}</p>
        {account.overdueCents > 0 && <p className="text-sm">Vencido: {money(account.overdueCents)}</p>}
      </section>

      <PortalCard title="Cuotas pendientes" className="mb-4">
        {pending.length === 0 ? (
          <PortalEmpty text="No tenés cuotas pendientes." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {pending.map((c) => {
              const outstanding = toCents(c.amount) - toCents(c.paidAmount);
              const overdue = c.dueDate < today;
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.description}</p>
                    <p className={cn("text-xs", overdue ? "font-semibold text-red-600" : "text-zinc-500")}>
                      {overdue ? "Venció" : "Vence"} el {formatDate(c.dueDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular font-semibold">{money(outstanding)}</p>
                    {c.status === "PARTIAL" && <Badge tone="yellow">Pago parcial</Badge>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PortalCard>

      <PortalCard title="Pagos realizados">
        {payments.length === 0 ? (
          <PortalEmpty text="Todavía no hay pagos registrados." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {payments.map((p) => (
              <li key={p.id}>
                <Link href={`/socio/pagos/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm active:bg-zinc-50">
                  <div>
                    <p className="font-medium">{formatDate(calendarDateInTz(p.paidAt, ctx.settings.timezone))}</p>
                    <p className="text-xs text-zinc-500">
                      Recibo #{p.receiptNumber} · {p.method.name}
                    </p>
                  </div>
                  <span className="flex items-center gap-1">
                    <span className="tabular font-semibold">{formatMoney(p.amount, ctx.settings.currency)}</span>
                    <ChevronRight className="size-4 text-zinc-400" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PortalCard>
      <p className="mt-4 text-center text-xs text-zinc-500">Los pagos se registran en el gimnasio.</p>
    </>
  );
}
