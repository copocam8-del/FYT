import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { getOpenSession } from "@/server/modules/cash/service";
import { resolvePeriod } from "@/lib/periods";
import { PageHeader } from "@/components/ui/page-header";
import { PeriodFilter } from "@/components/ui/period-filter";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ExpenseDialog } from "@/components/admin/cash-forms";
import { ReasonDialog } from "@/components/members/member-dialogs";
import { formatDate, todayInTz, toInputDate } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import { createExpenseAction, voidExpenseAction } from "../caja/actions";

export const metadata: Metadata = { title: "Gastos" };

export default async function ExpensesPage({ searchParams }: PageProps<"/admin/gastos">) {
  const ctx = await requireStaff();
  const canManage = ctx.permissions.has("expenses.manage");
  if (!canManage && !ctx.permissions.has("finance.view")) (await import("next/navigation")).forbidden();
  const sp = (await searchParams) as Record<string, string | undefined>;
  const period = resolvePeriod(sp, ctx.settings.timezone, "mes");
  const where = { date: { gte: period.fromDate, lte: period.toDate } };
  // N9: los totales por categoría son totales financieros.
  const showTotals = ctx.permissions.has("finance.totals");
  const [expenses, categories, byCategory, open] = await Promise.all([
    ctx.db.expense.findMany({ where, orderBy: [{ date: "desc" }, { createdAt: "desc" }], include: { category: true }, take: 200 }),
    ctx.db.expenseCategory.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    showTotals ? ctx.db.expense.groupBy({ by: ["categoryId"], where: { ...where, voidedAt: null }, _sum: { amount: true } }) : Promise.resolve([]),
    getOpenSession(ctx.db),
  ]);
  const total = byCategory.reduce((s, c) => s + toCents(c._sum.amount), 0);
  const money = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, ctx.settings.currency);

  return (
    <>
      <PageHeader
        title="Gastos"
        description={`${period.label}: ${formatDate(period.fromDate)} al ${formatDate(period.toDate)}`}
        actions={canManage && <ExpenseDialog action={createExpenseAction} categories={categories} today={toInputDate(todayInTz(ctx.settings.timezone))} cashOpen={!!open} />}
      />
      <PeriodFilter action="/admin/gastos" period={period} />
      <div className={cn("grid gap-4", showTotals && "lg:grid-cols-[300px_1fr]")}>
        {showTotals && (
        <Card>
          <CardHeader title="Por categoría" />
          <CardBody>
            <p className="tabular font-display text-2xl font-bold">{money(total / 100)}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {byCategory
                .sort((a, b) => toCents(b._sum.amount) - toCents(a._sum.amount))
                .map((c) => {
                  const cents = toCents(c._sum.amount);
                  return (
                    <li key={c.categoryId}>
                      <div className="flex justify-between">
                        <span>{categories.find((x) => x.id === c.categoryId)?.name ?? "—"}</span>
                        <span className="tabular font-medium">{money(cents / 100)}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-zinc-100">
                        <div className="h-1.5 rounded-full bg-[#0891B2]" style={{ width: `${total ? (cents / total) * 100 : 0}%` }} />
                      </div>
                    </li>
                  );
                })}
            </ul>
          </CardBody>
        </Card>
        )}
        <Card>
          {expenses.length === 0 ? (
            <EmptyState title="No hay gastos en este período" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Fecha</Th>
                  <Th>Descripción</Th>
                  <Th>Categoría</Th>
                  <Th className="text-right">Importe</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <Tr key={e.id} className={cn(e.voidedAt && "text-zinc-400")}>
                    <Td label="Fecha" className="tabular">{formatDate(e.date)}</Td>
                    <Td main className={cn(e.voidedAt && "line-through")}>
                      {e.description}
                      {e.paidFromCash && <Badge className="ml-2">Caja</Badge>}
                      {e.voidedAt && <Badge className="ml-2">Anulado</Badge>}
                    </Td>
                    <Td label="Categoría">{e.category.name}</Td>
                    <Td label="Importe" className={cn("tabular text-right font-medium", e.voidedAt && "line-through")}>{money(e.amount)}</Td>
                    <Td className="text-right">
                      {canManage && !e.voidedAt && <ReasonDialog title="Anular gasto" triggerLabel="Anular" action={voidExpenseAction.bind(null, e.id)} confirmLabel="Anular gasto" danger />}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
