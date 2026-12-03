import { z } from "zod";
import { assertCan, assertModule, type ServiceContext } from "@/server/context";
import { audit } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { addDays, formatDate, parseCalendarDate, todayInTz } from "@/lib/dates";
import { centsToDecimalString, parseMoneyInput, toCents } from "@/lib/money";
import { computeEndDate } from "./plans";
import { createChargeTx, reconcileMember, registerPaymentTx } from "./ledger";

export const assignMembershipSchema = z.object({
  memberId: z.string().min(1),
  planId: z.string().min(1, "Elegí un plan"),
  startDate: z.string().optional(),
  /** Precio especial (descuento). Si no se indica, el del plan. */
  price: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
  /** Cobro inmediato opcional. */
  payAmount: z.string().optional(),
  payMethodId: z.string().optional(),
});

export type AssignMembershipInput = z.input<typeof assignMembershipSchema>;

/**
 * Fecha de inicio sugerida (decisión N4): el día siguiente al último vencimiento si todavía no venció; si no, hoy.
 */
export async function suggestedStartDate(ctx: ServiceContext, memberId: string): Promise<Date> {
  const today = todayInTz(ctx.settings.timezone);
  const last = await ctx.db.membership.findFirst({
    where: { memberId, status: "ACTIVE" },
    orderBy: { endDate: "desc" },
  });
  if (last && last.endDate >= today) return addDays(last.endDate, 1);
  return today;
}

/**
 * Asigna (o renueva) un plan: crea la membresía con el precio del momento y genera el cargo de la cuota.
 * Si se indica un cobro, se registra el pago en la misma transacción.
 */
export async function assignMembership(ctx: ServiceContext, input: AssignMembershipInput) {
  assertCan(ctx, "memberships.manage");
  const data = assignMembershipSchema.parse(input);
  const member = await ctx.db.member.findUnique({ where: { id: data.memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  if (member.status !== "ACTIVE") throw new AppError("El socio está dado de baja. Reactivalo antes de asignarle un plan.");
  const plan = await ctx.db.plan.findUnique({ where: { id: data.planId } });
  if (!plan || !plan.active) throw new ValidationError("Plan inválido.", { planId: ["Inválido"] });
  if (plan.isTrial) {
    assertModule(ctx, "TRIALS");
    const previousTrial = await ctx.db.membership.findFirst({ where: { memberId: member.id, plan: { isTrial: true } } });
    if (previousTrial) throw new AppError("Este socio ya usó un período de prueba.");
  }

  const startDate = data.startDate ? parseCalendarDate(data.startDate) : await suggestedStartDate(ctx, member.id);
  if (!startDate) throw new ValidationError("Fecha de inicio inválida.", { startDate: ["Inválida"] });
  const endDate = computeEndDate(startDate, plan.durationValue, plan.durationUnit);

  let priceCents = toCents(plan.price);
  if (data.price !== undefined && data.price !== "") {
    if (!ctx.permissions.has("charges.manage") && !ctx.permissions.has("plans.manage")) {
      throw new AppError("No tenés permiso para cambiar el precio.");
    }
    const parsed = parseMoneyInput(data.price);
    if (parsed === null || parsed < 0) throw new ValidationError("Precio inválido.", { price: ["Inválido"] });
    priceCents = parsed;
  }

  const payCents = data.payAmount ? parseMoneyInput(data.payAmount) : null;
  if (data.payAmount && (payCents === null || payCents <= 0)) throw new ValidationError("Importe a cobrar inválido.", { payAmount: ["Inválido"] });
  if (payCents && !ctx.permissions.has("payments.collect")) throw new AppError("No tenés permiso para cobrar.");

  const overlapping = await ctx.db.membership.findFirst({
    where: { memberId: member.id, status: "ACTIVE", startDate: { lte: endDate }, endDate: { gte: startDate } },
  });
  if (overlapping) {
    throw new AppError(
      `Se superpone con otra membresía vigente (${formatDate(overlapping.startDate)} al ${formatDate(overlapping.endDate)}). Elegí otra fecha de inicio.`,
    );
  }

  return ctx.db.$transaction(async (tx) => {
    const membership = await tx.membership.create({
      data: {
        tenantId: ctx.tenantId,
        memberId: member.id,
        planId: plan.id,
        startDate,
        endDate,
        price: centsToDecimalString(priceCents),
        notes: data.notes || null,
        createdById: ctx.userId,
      },
    });
    if (priceCents > 0) {
      await createChargeTx(tx, ctx, {
        memberId: member.id,
        type: "MEMBERSHIP",
        description: `${plan.name} (${formatDate(startDate)} al ${formatDate(endDate)})`,
        amountCents: priceCents,
        dueDate: addDays(startDate, plan.graceDays ?? ctx.settings.defaultGraceDays),
        membershipId: membership.id,
      });
    }
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "membership.create",
      entity: "Membership",
      entityId: membership.id,
      after: { memberId: member.id, plan: plan.name, startDate, endDate, price: priceCents / 100 },
      ip: ctx.ip,
    });
    await tx.notification.create({
      data: {
        tenantId: ctx.tenantId,
        memberId: member.id,
        kind: "membership",
        title: "Membresía actualizada",
        body: `Tu plan ${plan.name} está vigente del ${formatDate(startDate)} al ${formatDate(endDate)}.`,
      },
    });
    let payment = null;
    if (payCents) {
      payment = await registerPaymentTx(tx, ctx, {
        memberId: member.id,
        amountCents: payCents,
        methodId: data.payMethodId ?? "",
      });
    }
    return { membership, payment };
  });
}

/** Cancela una membresía. Opcionalmente anula la cuota pendiente asociada. */
export async function cancelMembership(ctx: ServiceContext, membershipId: string, reason: string, voidPendingCharges: boolean) {
  assertCan(ctx, "memberships.manage");
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new ValidationError("Indicá el motivo.", { reason: ["Requerido"] });
  if (voidPendingCharges) assertCan(ctx, "payments.void");
  const membership = await ctx.db.membership.findUnique({ where: { id: membershipId } });
  if (!membership) throw new NotFoundError("Membresía no encontrada.");
  if (membership.status === "CANCELLED") throw new AppError("La membresía ya está cancelada.");
  await ctx.db.$transaction(async (tx) => {
    await tx.membership.update({
      where: { id: membershipId },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: cleanReason },
    });
    if (voidPendingCharges) {
      const pending = await tx.charge.findMany({ where: { membershipId, status: { in: ["PENDING", "PARTIAL"] } } });
      for (const c of pending) {
        await tx.paymentAllocation.deleteMany({ where: { chargeId: c.id } });
        await tx.charge.update({
          where: { id: c.id },
          data: { status: "VOIDED", paidAmount: "0", voidedAt: new Date(), voidReason: `Membresía cancelada: ${cleanReason}` },
        });
      }
      await reconcileMember(tx, ctx.tenantId, membership.memberId);
    }
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "membership.cancel",
      entity: "Membership",
      entityId: membershipId,
      before: { status: "ACTIVE" },
      after: { status: "CANCELLED", reason: cleanReason, voidPendingCharges },
      ip: ctx.ip,
    });
  });
}

export const freezeSchema = z.object({
  startDate: z.string().min(1, "Requerido"),
  days: z.coerce.number().int().min(1, "Mínimo 1 día").max(365),
  reason: z.string().trim().min(3, "Indicá el motivo").max(300),
});

/**
 * Congela una membresía (módulo opcional): extiende el vencimiento por los días congelados.
 * Respeta los límites configurados por el gimnasio.
 */
export async function freezeMembership(ctx: ServiceContext, membershipId: string, input: z.input<typeof freezeSchema>) {
  assertModule(ctx, "MEMBERSHIP_FREEZE");
  assertCan(ctx, "memberships.manage");
  const data = freezeSchema.parse(input);
  const startDate = parseCalendarDate(data.startDate);
  if (!startDate) throw new ValidationError("Fecha inválida.", { startDate: ["Inválida"] });
  const membership = await ctx.db.membership.findUnique({ where: { id: membershipId } });
  if (!membership || membership.status !== "ACTIVE") throw new NotFoundError("Membresía no encontrada.");
  if (startDate < membership.startDate || startDate > membership.endDate) {
    throw new ValidationError("El congelamiento tiene que empezar dentro del período de la membresía.", { startDate: ["Fuera del período"] });
  }
  const { freezeMinDays, freezeMaxDaysPerYear } = ctx.settings;
  if (data.days < freezeMinDays) throw new ValidationError(`El mínimo es ${freezeMinDays} días.`, { days: ["Muy corto"] });
  const yearAgo = addDays(startDate, -365);
  const previous = await ctx.db.membershipFreeze.aggregate({
    where: { membership: { memberId: membership.memberId }, startDate: { gte: yearAgo } },
    _sum: { days: true },
  });
  const used = previous._sum.days ?? 0;
  if (used + data.days > freezeMaxDaysPerYear) {
    throw new ValidationError(`Supera el máximo anual de ${freezeMaxDaysPerYear} días (ya usó ${used}).`, { days: ["Supera el máximo"] });
  }
  const later = await ctx.db.membership.findFirst({
    where: { memberId: membership.memberId, status: "ACTIVE", startDate: { gt: membership.endDate } },
  });
  if (later) throw new AppError("El socio ya tiene una renovación cargada después de esta membresía. Cancelala o ajustala antes de congelar.");

  const newEnd = addDays(membership.endDate, data.days);
  await ctx.db.$transaction(async (tx) => {
    await tx.membershipFreeze.create({
      data: { tenantId: ctx.tenantId, membershipId, startDate, days: data.days, reason: data.reason, createdById: ctx.userId },
    });
    await tx.membership.update({
      where: { id: membershipId },
      data: { endDate: newEnd, frozenDays: { increment: data.days } },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "membership.freeze",
      entity: "Membership",
      entityId: membershipId,
      before: { endDate: membership.endDate },
      after: { endDate: newEnd, days: data.days, from: startDate, reason: data.reason },
      ip: ctx.ip,
    });
    await tx.notification.create({
      data: {
        tenantId: ctx.tenantId,
        memberId: membership.memberId,
        kind: "membership",
        title: "Membresía congelada",
        body: `Congelamos tu membresía ${data.days} días desde el ${formatDate(startDate)}. Nuevo vencimiento: ${formatDate(newEnd)}.`,
      },
    });
  });
}
