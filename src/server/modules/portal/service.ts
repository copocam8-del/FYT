import type { MemberContext } from "@/server/context";
import { loadMemberStatus } from "@/server/modules/members/load-status";
import { getAccountSummary } from "@/server/modules/billing/ledger";
import { todayInTz } from "@/lib/dates";

/**
 * Lecturas del portal del socio. Todas filtran por ctx.memberId (además del aislamiento por gimnasio):
 * un socio NUNCA ve datos de otro socio.
 */
export async function getPortalHome(ctx: MemberContext) {
  const today = todayInTz(ctx.settings.timezone);
  const [member, status, account, lastVisit, notifications] = await Promise.all([
    ctx.db.member.findUniqueOrThrow({ where: { id: ctx.memberId }, select: { id: true, firstName: true, lastName: true, number: true, photoId: true, qrToken: true } }),
    loadMemberStatus(ctx.db, ctx.settings, ctx.memberId),
    getAccountSummary(ctx.db, ctx.memberId, today),
    ctx.db.accessLog.findFirst({ where: { memberId: ctx.memberId, result: { not: "DENIED" } }, orderBy: { checkInAt: "desc" } }),
    ctx.db.notification.findMany({ where: { memberId: ctx.memberId, readAt: null }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  return { member, status: status!, account, lastVisit, notifications };
}

export async function getPortalMemberships(ctx: MemberContext) {
  return ctx.db.membership.findMany({
    where: { memberId: ctx.memberId },
    orderBy: { startDate: "desc" },
    include: { plan: { select: { name: true, description: true, conditions: true } }, freezes: { orderBy: { startDate: "desc" } } },
  });
}

export async function getPortalPayments(ctx: MemberContext) {
  const today = todayInTz(ctx.settings.timezone);
  const [payments, pending, account] = await Promise.all([
    ctx.db.payment.findMany({ where: { memberId: ctx.memberId, status: "VALID" }, orderBy: { paidAt: "desc" }, take: 50, include: { method: { select: { name: true } } } }),
    ctx.db.charge.findMany({ where: { memberId: ctx.memberId, status: { in: ["PENDING", "PARTIAL"] } }, orderBy: { dueDate: "asc" } }),
    getAccountSummary(ctx.db, ctx.memberId, today),
  ]);
  return { payments, pending, account, today };
}

export async function getPortalReceipt(ctx: MemberContext, paymentId: string) {
  return ctx.db.payment.findFirst({
    where: { id: paymentId, memberId: ctx.memberId },
    include: { method: true, member: true, allocations: { include: { charge: true } } },
  });
}

export async function getPortalVisits(ctx: MemberContext, take = 60) {
  return ctx.db.accessLog.findMany({ where: { memberId: ctx.memberId, result: { not: "DENIED" } }, orderBy: { checkInAt: "desc" }, take });
}

export async function markNotificationsRead(ctx: MemberContext) {
  await ctx.db.notification.updateMany({ where: { memberId: ctx.memberId, readAt: null }, data: { readAt: new Date() } });
}
