import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { listPayments } from "@/server/modules/billing/payments-query";
import { resolvePeriod } from "@/lib/periods";
import { PageHeader } from "@/components/ui/page-header";
import { PeriodFilter } from "@/components/ui/period-filter";
import { Card } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { LinkButton } from "@/components/ui/button";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Cobros" };

const PAGE_SIZE = 50;

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/pagos">) {
  const ctx = await requireStaff("payments.view");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const period = resolvePeriod(sp, ctx.settings.timezone, "hoy");
  const page = Number(sp.pagina) || 1;
  const methods = await ctx.db.paymentMethod.findMany({ orderBy: { name: "asc" } });
  const methodId = methods.some((m) => m.id === sp.medio) ? sp.medio : undefined;
  const { rows, total, totals, byMethod } = await listPayments(ctx, period, { methodId, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE });
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, ctx.settings.currency);
  const qs = new URLSearchParams(Object.entries({ periodo: period.key, desde: sp.desde, hasta: sp.hasta, medio: methodId }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PageHeader
        title="Cobros"
        description={`${period.label}: ${formatDate(period.fromDate)} al ${formatDate(period.toDate)}`}
        actions={
          ctx.permissions.has("reports.view") && ctx.permissions.has("finance.totals") && (
            <LinkButton href={`/admin/pagos/exportar?${qs}`} variant="secondary" prefetch={false}>
              <Download className="size-4" /> Exportar Excel
            </LinkButton>
          )
        }
      />
      <PeriodFilter
        action="/admin/pagos"
        period={period}
        extra={
          <label className="text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">Medio</span>
            <select name="medio" defaultValue={methodId ?? ""} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm">
              <option value="">Todos</option>
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {totals && byMethod ? (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Total cobrado" value={money(totals._sum.amount)} hint={`${totals._count} pagos válidos`} />
          {byMethod
            .sort((a, b) => toCents(b._sum.amount) - toCents(a._sum.amount))
            .slice(0, 3)
            .map((m) => (
              <Stat key={m.methodId} label={methods.find((x) => x.id === m.methodId)?.name ?? "—"} value={money(m._sum.amount)} hint={`${m._count} pagos`} />
            ))}
        </div>
      ) : (
        <p className="mb-4 text-sm text-zinc-500">Los totales de períodos de más de un día solo los ven quienes tienen el permiso &quot;Ver totales financieros&quot;.</p>
      )}
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No hay cobros en este período" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Recibo</Th>
                  <Th>Fecha</Th>
                  <Th>Socio</Th>
                  <Th>Medio</Th>
                  <Th className="text-right">Importe</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <Tr key={p.id} className={cn(p.status === "VOIDED" && "text-zinc-400")}>
                    <Td main>
                      #{p.receiptNumber} {p.status === "VOIDED" && <Badge tone="gray">Anulado</Badge>}
                    </Td>
                    <Td label="Fecha" className="tabular">{formatDateTime(p.paidAt, ctx.settings.timezone)}</Td>
                    <Td label="Socio">
                      <Link href={`/admin/socios/${p.member.id}?tab=cuenta`} className="hover:underline">
                        {p.member.lastName}, {p.member.firstName}
                      </Link>
                    </Td>
                    <Td label="Medio">{p.method.name}</Td>
                    <Td label="Importe" className={cn("tabular text-right font-semibold", p.status === "VOIDED" && "line-through")}>{money(p.amount)}</Td>
                    <Td className="text-right">
                      <Link href={`/admin/pagos/${p.id}/recibo`} className="text-sm font-medium text-zinc-600 hover:text-zinc-900">
                        Recibo
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} href={(n) => `/admin/pagos?${qs}&pagina=${n}`} />
          </>
        )}
      </Card>
    </>
  );
}
