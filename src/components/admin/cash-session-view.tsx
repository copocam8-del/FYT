import type { ServiceContext } from "@/server/context";
import { computeSessionTotals } from "@/server/modules/cash/service";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

const TYPE_LABEL = { INCOME: "Ingreso", EXPENSE: "Egreso", WITHDRAWAL: "Retiro", DEPOSIT: "Depósito" } as const;

/** Resumen y movimientos de una sesión de caja (abierta o cerrada). */
export async function CashSessionView({ ctx, sessionId }: { ctx: ServiceContext; sessionId: string }) {
  const tz = ctx.settings.timezone;
  const money = (c: number) => formatMoney(c / 100, ctx.settings.currency);
  const [totals, movements] = await Promise.all([
    computeSessionTotals(ctx.db, sessionId),
    ctx.db.cashMovement.findMany({ where: { sessionId }, orderBy: { createdAt: "desc" }, include: { method: true } }),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Card>
        <CardHeader title="Arqueo" />
        <CardBody>
          <dl className="space-y-2 text-sm">
            <Row label="Efectivo inicial" value={money(totals.openingCents)} />
            <Row label="+ Cobros en efectivo" value={money(totals.cashIncomeCents)} />
            <Row label="+ Depósitos" value={money(totals.depositsCents)} />
            <Row label="− Egresos en efectivo" value={money(totals.cashExpenseCents)} />
            <Row label="− Retiros" value={money(totals.withdrawalsCents)} />
            <div className="border-t border-zinc-200 pt-2">
              <Row label="Efectivo esperado" value={money(totals.expectedCashCents)} strong />
            </div>
          </dl>
          {totals.byMethod.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Cobros por medio</p>
              <dl className="space-y-1.5 text-sm">
                {totals.byMethod.map((m) => (
                  <Row key={m.name} label={m.name} value={money(m.incomeCents - m.expenseCents)} />
                ))}
              </dl>
            </div>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Movimientos" description={`${movements.length} movimientos`} />
        {movements.length === 0 ? (
          <p className="px-5 py-4 text-sm text-zinc-500">Todavía no hay movimientos.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Hora</Th>
                <Th>Concepto</Th>
                <Th>Tipo</Th>
                <Th>Medio</Th>
                <Th className="text-right">Importe</Th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => {
                const out = m.type === "EXPENSE" || m.type === "WITHDRAWAL";
                return (
                  <Tr key={m.id} className={cn(m.voided && "text-zinc-400 line-through")}>
                    <Td label="Hora" className="tabular">
                      {formatTime(m.createdAt, tz)}
                    </Td>
                    <Td main>{m.concept}</Td>
                    <Td label="Tipo">
                      <Badge tone={out ? "red" : "green"}>{TYPE_LABEL[m.type]}</Badge>
                      {m.voided && <Badge className="ml-1">Anulado</Badge>}
                    </Td>
                    <Td label="Medio">{m.method?.name ?? "Efectivo"}</Td>
                    <Td label="Importe" className={cn("tabular text-right font-medium", out ? "text-red-600" : "text-emerald-700")}>
                      {out ? "−" : "+"}
                      {formatMoney(m.amount, ctx.settings.currency)}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className={cn("text-zinc-600", strong && "font-semibold text-zinc-900")}>{label}</dt>
      <dd className={cn("tabular", strong && "font-display text-lg font-bold")}>{value}</dd>
    </div>
  );
}

export function sessionTitle(s: { openedAt: Date; closedAt: Date | null }, tz: string) {
  return `${formatDateTime(s.openedAt, tz)}${s.closedAt ? ` → ${formatTime(s.closedAt, tz)}` : ""}`;
}
