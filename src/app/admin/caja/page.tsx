import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { computeSessionTotals, getOpenSession } from "@/server/modules/cash/service";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CashSessionView, sessionTitle } from "@/components/admin/cash-session-view";
import { CashMovementDialog, CloseCashDialog, OpenCashForm } from "@/components/admin/cash-forms";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import { cashMovementAction, closeCashAction, openCashAction } from "./actions";

export const metadata: Metadata = { title: "Caja" };

export default async function CashPage() {
  const ctx = await requireStaff();
  const canOperate = ctx.permissions.has("cash.operate");
  const canView = ctx.permissions.has("cash.view");
  if (!canOperate && !canView) (await import("next/navigation")).forbidden();
  const tz = ctx.settings.timezone;
  const open = await getOpenSession(ctx.db);
  const totals = open ? await computeSessionTotals(ctx.db, open.id) : null;
  const history = canView
    ? await ctx.db.cashSession.findMany({ where: { status: "CLOSED" }, orderBy: { closedAt: "desc" }, take: 20 })
    : [];
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, ctx.settings.currency);

  return (
    <>
      <PageHeader
        title="Caja"
        description={open ? `Abierta desde ${sessionTitle(open, tz)}` : "La caja está cerrada."}
        actions={
          open &&
          canOperate && (
            <>
              <CashMovementDialog action={cashMovementAction} />
              <CloseCashDialog action={closeCashAction} expected={money(totals!.expectedCashCents / 100)} />
            </>
          )
        }
      />
      {!open && canOperate && (
        <Card className="mb-6">
          <CardHeader title="Abrir caja" description="Indicá con cuánto efectivo empezás el turno." />
          <CardBody>
            <OpenCashForm action={openCashAction} />
          </CardBody>
        </Card>
      )}
      {open && <CashSessionView ctx={ctx} sessionId={open.id} />}

      {canView && (
        <Card className="mt-6">
          <CardHeader title="Cajas anteriores" />
          {history.length === 0 ? (
            <p className="px-5 py-4 text-sm text-zinc-500">Todavía no hay cajas cerradas.</p>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Turno</Th>
                  <Th className="text-right">Esperado</Th>
                  <Th className="text-right">Contado</Th>
                  <Th className="text-right">Diferencia</Th>
                </tr>
              </thead>
              <tbody>
                {history.map((s) => {
                  const diff = toCents(s.difference);
                  return (
                    <Tr key={s.id}>
                      <Td main>
                        <Link href={`/admin/caja/${s.id}`} className="hover:underline">
                          {sessionTitle(s, tz)}
                        </Link>
                      </Td>
                      <Td label="Esperado" className="tabular text-right">{money(s.expectedAmount)}</Td>
                      <Td label="Contado" className="tabular text-right">{money(s.countedAmount)}</Td>
                      <Td label="Diferencia" className={cn("tabular text-right font-semibold", diff < 0 ? "text-red-600" : diff > 0 ? "text-amber-600" : "text-emerald-700")}>
                        {diff === 0 ? <Badge tone="green">Sin diferencia</Badge> : money(diff / 100)}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </>
  );
}
