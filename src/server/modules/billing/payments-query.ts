import type { Prisma } from "@/generated/prisma/client";
import { assertCan, type ServiceContext } from "@/server/context";
import type { ResolvedPeriod } from "@/lib/periods";

export function paymentsWhere(period: ResolvedPeriod, methodId?: string, includeVoided = true): Prisma.PaymentWhereInput {
  return {
    paidAt: { gte: period.start, lt: period.end },
    ...(methodId ? { methodId } : {}),
    ...(includeVoided ? {} : { status: "VALID" }),
  };
}

/**
 * N9: los totales de un período de más de un día son "totales financieros" (permiso finance.totals).
 * Los del día sí los ve quien cobra, porque los necesita para cuadrar la caja.
 */
export function canSeePeriodTotals(ctx: Pick<ServiceContext, "permissions">, period: ResolvedPeriod) {
  return ctx.permissions.has("finance.totals") || period.fromDate.getTime() === period.toDate.getTime();
}

export async function listPayments(ctx: ServiceContext, period: ResolvedPeriod, opts: { methodId?: string; take?: number; skip?: number } = {}) {
  assertCan(ctx, "payments.view");
  const where = paymentsWhere(period, opts.methodId);
  const showTotals = canSeePeriodTotals(ctx, period);
  const [rows, total, totals, byMethod] = await Promise.all([
    ctx.db.payment.findMany({
      where,
      orderBy: { paidAt: "desc" },
      take: opts.take ?? 50,
      skip: opts.skip ?? 0,
      include: { member: { select: { id: true, firstName: true, lastName: true, number: true } }, method: true },
    }),
    ctx.db.payment.count({ where }),
    showTotals ? ctx.db.payment.aggregate({ where: { ...where, status: "VALID" }, _sum: { amount: true }, _count: true }) : null,
    showTotals ? ctx.db.payment.groupBy({ by: ["methodId"], where: { ...where, status: "VALID" }, _sum: { amount: true }, _count: true }) : null,
  ]);
  return { rows, total, totals, byMethod };
}
