import { Prisma } from "@/generated/prisma/client";
import type { ServiceContext } from "@/server/context";
import { addDays, instantDaysAgo, startOfDayInTz, startOfMonth, todayInTz, toInputDate } from "@/lib/dates";
import { toCents } from "@/lib/money";

/**
 * Indicadores del dashboard (sección 5). Todo se CALCULA desde los datos de origen
 * (pagos, accesos, membresías, gastos): no se guardan totales duplicados.
 *
 * ⚠️ Las consultas SQL crudas de este archivo no pasan por el cliente de tenant:
 * todas filtran explícitamente por "tenantId" (verificado en tests/dashboard.test.ts).
 */

export type DailyPoint = { date: string; value: number };
export type HourPoint = { hour: number; value: number };

export async function getDashboard(ctx: ServiceContext) {
  const tz = ctx.settings.timezone;
  const today = todayInTz(tz);
  const todayStart = startOfDayInTz(today, tz);
  const monthStart = startOfMonth(today);
  const monthStartInstant = startOfDayInTz(monthStart, tz);
  const prevMonthStart = startOfMonth(addDays(monthStart, -1));
  const prevMonthStartInstant = startOfDayInTz(prevMonthStart, tz);
  // Mismo día del mes anterior (para comparar el mes en curso contra el mismo tramo del anterior).
  const prevMonthSameDay = startOfDayInTz(addDays(prevMonthStart, today.getUTCDate()), tz);
  const weekAgo = startOfDayInTz(addDays(today, -6), tz);
  const twoWeeksAgo = startOfDayInTz(addDays(today, -13), tz);
  const since30 = startOfDayInTz(addDays(today, -29), tz);
  const inactiveSince = instantDaysAgo(ctx.settings.inactivityDays);
  const t = ctx.tenantId;
  const db = ctx.db;
  const validMembership = { status: "ACTIVE" as const };
  // N9: los totales financieros (mes, gastos, ganancia, serie de recaudación) solo se calculan con "finance.totals".
  const canFinance = ctx.permissions.has("finance.view");
  const canTotals = ctx.permissions.has("finance.totals");
  const none = Promise.resolve(null);

  const [
    totalMembers,
    activeMembers,
    newMembers,
    dropsThisMonth,
    expiring,
    debtors,
    overdueAgg,
    visitsToday,
    visitsWeek,
    visitsPrevWeek,
    revenueToday,
    revenueMonth,
    revenuePrevMonth,
    expensesMonth,
    noPhoto,
    inactiveMembers,
    lastClosedCash,
  ] = await Promise.all([
    db.member.count({ where: { status: "ACTIVE" } }),
    db.member.count({ where: { status: "ACTIVE", memberships: { some: { ...validMembership, startDate: { lte: today }, endDate: { gte: today } } } } }),
    db.member.count({ where: { joinedAt: { gte: monthStart } } }),
    db.memberStatusChange.count({ where: { type: "DEACTIVATED", createdAt: { gte: monthStartInstant } } }),
    db.member.count({
      where: {
        status: "ACTIVE",
        memberships: {
          some: { ...validMembership, startDate: { lte: today }, endDate: { gte: today, lte: addDays(today, ctx.settings.dueSoonDays) } },
          none: { ...validMembership, endDate: { gt: addDays(today, ctx.settings.dueSoonDays) } },
        },
      },
    }),
    db.member.count({ where: { status: "ACTIVE", charges: { some: { status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: today } } } } }),
    db.charge.aggregate({ where: { status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: today } }, _sum: { amount: true, paidAmount: true } }),
    db.accessLog.count({ where: { result: { not: "DENIED" }, checkInAt: { gte: todayStart } } }),
    db.accessLog.count({ where: { result: { not: "DENIED" }, checkInAt: { gte: weekAgo } } }),
    db.accessLog.count({ where: { result: { not: "DENIED" }, checkInAt: { gte: twoWeeksAgo, lt: weekAgo } } }),
    canFinance ? db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: todayStart } }, _sum: { amount: true } }) : none,
    canTotals ? db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: monthStartInstant } }, _sum: { amount: true } }) : none,
    canTotals ? db.payment.aggregate({ where: { status: "VALID", paidAt: { gte: prevMonthStartInstant, lt: prevMonthSameDay } }, _sum: { amount: true } }) : none,
    canTotals ? db.expense.aggregate({ where: { voidedAt: null, date: { gte: monthStart, lte: today } }, _sum: { amount: true } }) : none,
    db.member.count({ where: { status: "ACTIVE", photoId: null } }),
    db.member.count({
      where: {
        status: "ACTIVE",
        memberships: { some: { ...validMembership, startDate: { lte: today }, endDate: { gte: today } } },
        accessLogs: { none: { checkInAt: { gte: inactiveSince }, result: { not: "DENIED" } } },
      },
    }),
    canFinance ? db.cashSession.findFirst({ where: { status: "CLOSED" }, orderBy: { closedAt: "desc" } }) : none,
  ]);

  const [revenueDaily, visitsDaily, hours] = await Promise.all([
    canTotals
      ? dailySeries(
          Prisma.sql`SELECT to_char(("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS d, SUM(amount)::float AS v
                 FROM "Payment" WHERE "tenantId" = ${t} AND status = 'VALID' AND "paidAt" >= ${since30} GROUP BY d`,
          ctx,
          today,
        )
      : none,
    dailySeries(
      Prisma.sql`SELECT to_char(("checkInAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS d, COUNT(*)::float AS v
                 FROM "AccessLog" WHERE "tenantId" = ${t} AND result <> 'DENIED' AND "checkInAt" >= ${since30} GROUP BY d`,
      ctx,
      today,
    ),
    hourlyDistribution(ctx, since30),
  ]);

  const overdueCents = toCents(overdueAgg._sum.amount) - toCents(overdueAgg._sum.paidAmount);
  const revenueMonthCents = revenueMonth ? toCents(revenueMonth._sum.amount) : null;
  const expensesMonthCents = expensesMonth ? toCents(expensesMonth._sum.amount) : null;
  const openHours = hours.filter((h) => h.value > 0);
  const peak = [...openHours].sort((a, b) => b.value - a.value).slice(0, 3);
  const low = [...openHours].sort((a, b) => a.value - b.value).slice(0, 3);

  return {
    members: {
      total: totalMembers,
      active: activeMembers,
      withoutCurrent: totalMembers - activeMembers,
      new: newMembers,
      drops: dropsThisMonth,
      expiring,
      debtors,
      noPhoto,
      inactive: inactiveMembers,
    },
    attendance: { today: visitsToday, week: visitsWeek, prevWeek: visitsPrevWeek, daily: visitsDaily, hours, peak, low },
    // null = sin permiso "finance.view"; totals null = sin permiso "finance.totals".
    finance: canFinance
      ? {
          todayCents: revenueToday ? toCents(revenueToday._sum.amount) : 0,
          overdueCents,
          totals:
            revenueMonthCents !== null && expensesMonthCents !== null
              ? {
                  monthCents: revenueMonthCents,
                  prevMonthSamePeriodCents: revenuePrevMonth ? toCents(revenuePrevMonth._sum.amount) : 0,
                  expensesMonthCents,
                  profitMonthCents: revenueMonthCents - expensesMonthCents,
                  daily: revenueDaily ?? [],
                }
              : null,
        }
      : null,
    lastClosedCash,
  };
}

async function dailySeries(query: Prisma.Sql, ctx: ServiceContext, today: Date): Promise<DailyPoint[]> {
  const rows = await ctx.db.$queryRaw<{ d: string; v: number }[]>(query);
  const map = new Map(rows.map((r) => [r.d, Number(r.v)]));
  return Array.from({ length: 30 }, (_, i) => {
    const date = toInputDate(addDays(today, i - 29));
    return { date, value: map.get(date) ?? 0 };
  });
}

/** Ingresos por hora del día (últimos 30 días) en la zona del gimnasio. */
export async function hourlyDistribution(ctx: ServiceContext, since: Date): Promise<HourPoint[]> {
  const rows = await ctx.db.$queryRaw<{ h: number; v: number }[]>(Prisma.sql`
    SELECT EXTRACT(HOUR FROM ("checkInAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ctx.settings.timezone})::int AS h, COUNT(*)::int AS v
    FROM "AccessLog" WHERE "tenantId" = ${ctx.tenantId} AND result <> 'DENIED' AND "checkInAt" >= ${since}
    GROUP BY h`);
  const map = new Map(rows.map((r) => [Number(r.h), Number(r.v)]));
  return Array.from({ length: 24 }, (_, hour) => ({ hour, value: map.get(hour) ?? 0 }));
}
