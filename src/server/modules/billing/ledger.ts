import { z } from "zod";
import type { ChargeType } from "@/generated/prisma/enums";
import { assertCan, type ServiceContext } from "@/server/context";
import type { TenantDb, TenantTx } from "@/server/db/tenant";
import { audit } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { centsToDecimalString, formatMoney, toCents } from "@/lib/money";
import { todayInTz, parseCalendarDate } from "@/lib/dates";
import { nextCounter } from "@/server/modules/counters";

/**
 * CUENTA CORRIENTE DEL SOCIO
 *
 * - Cargo (Charge): lo que el socio debe (cuota, producto, recargo...).
 * - Pago (Payment): dinero recibido.
 * - Imputación (PaymentAllocation): qué parte de cada pago cancela qué cargo. Se asigna automáticamente
 *   al cargo más antiguo (FIFO). Lo que sobra queda como saldo a favor y se imputa solo al próximo cargo.
 *
 * Nada se borra: pagos y cargos se ANULAN con motivo. Toda operación corre en una transacción que
 * bloquea al socio (SELECT ... FOR UPDATE) para que dos cobros simultáneos no se pisen.
 */

type Db = TenantDb | TenantTx;

/** Bloquea la fila del socio durante la transacción (serializa operaciones de dinero del mismo socio). */
async function lockMember(tx: TenantTx, tenantId: string, memberId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Member" WHERE "tenantId" = ${tenantId} AND id = ${memberId} FOR UPDATE`;
  if (rows.length === 0) throw new NotFoundError("Socio no encontrado.");
}

/**
 * Recalcula imputaciones del socio: aplica el saldo libre de los pagos a los cargos pendientes (FIFO)
 * y actualiza paidAmount/estado de cada cargo desde la suma real de sus imputaciones.
 */
export async function reconcileMember(tx: TenantTx, tenantId: string, memberId: string) {
  const payments = await tx.payment.findMany({
    where: { memberId, status: "VALID" },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
    include: { allocations: { select: { amount: true } } },
  });
  const charges = await tx.charge.findMany({
    where: { memberId, status: { not: "VOIDED" } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    include: { allocations: { select: { amount: true } } },
  });

  const chargeState = charges.map((c) => ({
    id: c.id,
    amount: toCents(c.amount),
    allocated: c.allocations.reduce((s, a) => s + toCents(a.amount), 0),
    storedPaid: toCents(c.paidAmount),
    storedStatus: c.status,
  }));

  for (const p of payments) {
    let free = toCents(p.amount) - p.allocations.reduce((s, a) => s + toCents(a.amount), 0);
    for (const c of chargeState) {
      if (free <= 0) break;
      const outstanding = c.amount - c.allocated;
      if (outstanding <= 0) continue;
      const amount = Math.min(free, outstanding);
      await tx.paymentAllocation.create({
        data: { tenantId, paymentId: p.id, chargeId: c.id, amount: centsToDecimalString(amount) },
      });
      c.allocated += amount;
      free -= amount;
    }
  }

  for (const c of chargeState) {
    const status = c.allocated <= 0 ? "PENDING" : c.allocated >= c.amount ? "PAID" : "PARTIAL";
    if (c.allocated !== c.storedPaid || status !== c.storedStatus) {
      await tx.charge.update({ where: { id: c.id }, data: { paidAmount: centsToDecimalString(c.allocated), status } });
    }
  }
}

export type AccountSummary = {
  chargedCents: number;
  paidCents: number;
  /** > 0: debe. < 0: saldo a favor. */
  balanceCents: number;
  /** Pendiente de cargos ya vencidos (deuda). */
  overdueCents: number;
  /** Pendiente total de cargos (vencidos o no). */
  pendingCents: number;
};

export async function getAccountSummary(db: Db, memberId: string, today: Date): Promise<AccountSummary> {
  const [charges, payments, pendingCharges] = await Promise.all([
    db.charge.aggregate({ where: { memberId, status: { not: "VOIDED" } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { memberId, status: "VALID" }, _sum: { amount: true } }),
    db.charge.findMany({
      where: { memberId, status: { in: ["PENDING", "PARTIAL"] } },
      select: { amount: true, paidAmount: true, dueDate: true },
    }),
  ]);
  const chargedCents = toCents(charges._sum.amount);
  const paidCents = toCents(payments._sum.amount);
  let overdueCents = 0;
  let pendingCents = 0;
  for (const c of pendingCharges) {
    const outstanding = toCents(c.amount) - toCents(c.paidAmount);
    pendingCents += outstanding;
    if (c.dueDate < today) overdueCents += outstanding;
  }
  return { chargedCents, paidCents, balanceCents: chargedCents - paidCents, overdueCents, pendingCents };
}

/** Deuda vencida por socio (para listados y dashboard). */
export function overdueFromCharges(charges: { amount: unknown; paidAmount: unknown; dueDate: Date }[], today: Date) {
  return charges.reduce(
    (sum, c) => (c.dueDate < today ? sum + toCents(c.amount as never) - toCents(c.paidAmount as never) : sum),
    0,
  );
}

/** Vencimiento de la cuota impaga más antigua ya vencida (para la regla de bloqueo por deuda, N1). */
export function oldestOverdueDue(charges: { amount: unknown; paidAmount: unknown; dueDate: Date }[], today: Date): Date | null {
  let oldest: Date | null = null;
  for (const c of charges) {
    const outstanding = toCents(c.amount as never) - toCents(c.paidAmount as never);
    if (outstanding > 0 && c.dueDate < today && (!oldest || c.dueDate < oldest)) oldest = c.dueDate;
  }
  return oldest;
}

// ─────────────────────────────────────────────────────────────
// Cargos
// ─────────────────────────────────────────────────────────────

type NewCharge = {
  memberId: string;
  type: ChargeType;
  description: string;
  amountCents: number;
  dueDate: Date;
  membershipId?: string | null;
  lateFeeOfChargeId?: string | null;
};

/** Crea un cargo dentro de una transacción ya abierta (y re-imputa el saldo a favor si lo hay). */
export async function createChargeTx(tx: TenantTx, ctx: ServiceContext, input: NewCharge) {
  if (input.amountCents <= 0) throw new ValidationError("El importe debe ser mayor a cero.");
  await lockMember(tx, ctx.tenantId, input.memberId);
  const charge = await tx.charge.create({
    data: {
      tenantId: ctx.tenantId,
      memberId: input.memberId,
      type: input.type,
      description: input.description.slice(0, 200),
      amount: centsToDecimalString(input.amountCents),
      dueDate: input.dueDate,
      membershipId: input.membershipId ?? null,
      lateFeeOfChargeId: input.lateFeeOfChargeId ?? null,
      createdById: ctx.userId,
    },
  });
  await reconcileMember(tx, ctx.tenantId, input.memberId);
  await audit(tx, ctx.tenantId, {
    userId: ctx.userId,
    action: "charge.create",
    entity: "Charge",
    entityId: charge.id,
    after: { memberId: input.memberId, type: input.type, description: input.description, amount: input.amountCents / 100 },
    ip: ctx.ip,
  });
  return charge;
}

export const manualChargeSchema = z.object({
  memberId: z.string().min(1),
  description: z.string().trim().min(2, "Describí el cargo").max(200),
  amountCents: z.number().int().positive("El importe debe ser mayor a cero"),
  dueDate: z.string().optional(),
});

/** Cargo manual (por ejemplo, un producto, una inscripción o un ajuste). */
export async function createManualCharge(ctx: ServiceContext, input: z.input<typeof manualChargeSchema>) {
  assertCan(ctx, "charges.manage");
  const data = manualChargeSchema.parse(input);
  const today = todayInTz(ctx.settings.timezone);
  const dueDate = data.dueDate ? parseCalendarDate(data.dueDate) : today;
  if (!dueDate) throw new ValidationError("Fecha de vencimiento inválida.", { dueDate: ["Inválida"] });
  return ctx.db.$transaction((tx) =>
    createChargeTx(tx, ctx, { memberId: data.memberId, type: "OTHER", description: data.description, amountCents: data.amountCents, dueDate }),
  );
}

/**
 * Recargo por mora de UNA cuota (N3). Como máximo uno por cuota, aunque después se anule
 * (lo garantiza la restricción única sobre `lateFeeOfChargeId`).
 * Nunca se llama desde el control de acceso: registrar una asistencia no genera recargos.
 */
async function lateFeeTx(tx: TenantTx, ctx: ServiceContext, chargeId: string, today: Date) {
  const charge = await tx.charge.findUnique({
    where: { id: chargeId },
    include: { membership: { include: { plan: true } }, lateFees: { select: { id: true } } },
  });
  if (!charge) throw new NotFoundError("Cargo no encontrado.");
  if (charge.type !== "MEMBERSHIP") throw new AppError("El recargo solo se aplica a cuotas de membresía.");
  const fee = charge.membership?.plan.lateFee ? toCents(charge.membership.plan.lateFee) : 0;
  if (!fee) throw new AppError("El plan no tiene recargo por mora configurado.");
  if (charge.status === "PAID" || charge.status === "VOIDED") throw new AppError("La cuota no está pendiente.");
  if (charge.dueDate >= today) throw new AppError("La cuota todavía no está vencida.");
  if (charge.lateFees.length) throw new AppError("Ya se aplicó un recargo a esta cuota.");
  return createChargeTx(tx, ctx, {
    memberId: charge.memberId,
    type: "LATE_FEE",
    description: `Recargo por mora — ${charge.description}`,
    amountCents: fee,
    dueDate: today,
    membershipId: charge.membershipId,
    lateFeeOfChargeId: charge.id,
  });
}

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e && (e as { code?: string }).code === "P2002";
}

/** Recargo manual desde la ficha (cuando el gimnasio no usa el recargo automático, o para adelantarlo). */
export async function applyLateFee(ctx: ServiceContext, chargeId: string) {
  assertCan(ctx, "charges.manage");
  const today = todayInTz(ctx.settings.timezone);
  try {
    return await ctx.db.$transaction((tx) => lateFeeTx(tx, ctx, chargeId, today));
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError("Ya se aplicó un recargo a esta cuota.");
    throw e;
  }
}

/**
 * Recargo AUTOMÁTICO (N3, si el gimnasio lo activó): suma el recargo del plan a cada cuota cuyo plazo de pago venció.
 * Idempotente: se puede correr las veces que haga falta, nunca duplica. Lo ejecutan las tareas diarias
 * (src/server/jobs.ts), no el control de acceso.
 */
export async function applyAutomaticLateFees(ctx: ServiceContext): Promise<number> {
  if (!ctx.settings.autoLateFee) return 0;
  const today = todayInTz(ctx.settings.timezone);
  const due = await ctx.db.charge.findMany({
    where: {
      type: "MEMBERSHIP",
      status: { in: ["PENDING", "PARTIAL"] },
      dueDate: { lt: today },
      lateFees: { none: {} },
      membership: { plan: { lateFee: { gt: 0 } } },
    },
    select: { id: true },
    take: 500,
  });
  let applied = 0;
  for (const c of due) {
    try {
      await ctx.db.$transaction((tx) => lateFeeTx(tx, ctx, c.id, today));
      applied++;
    } catch (e) {
      // Otra ejecución lo aplicó primero, o la cuota se pagó mientras tanto: se ignora.
      if (!(isUniqueViolation(e) || e instanceof AppError)) throw e;
    }
  }
  return applied;
}

export async function voidCharge(ctx: ServiceContext, chargeId: string, reason: string) {
  assertCan(ctx, "payments.void");
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new ValidationError("Indicá el motivo de la anulación.", { reason: ["Requerido"] });
  const charge = await ctx.db.charge.findUnique({ where: { id: chargeId } });
  if (!charge) throw new NotFoundError("Cargo no encontrado.");
  if (charge.status === "VOIDED") throw new AppError("El cargo ya está anulado.");
  await ctx.db.$transaction(async (tx) => {
    await lockMember(tx, ctx.tenantId, charge.memberId);
    // Las imputaciones se liberan: el dinero de esos pagos vuelve a quedar disponible (saldo a favor u otros cargos).
    await tx.paymentAllocation.deleteMany({ where: { chargeId } });
    await tx.charge.update({
      where: { id: chargeId },
      data: { status: "VOIDED", paidAmount: "0", voidedAt: new Date(), voidReason: cleanReason },
    });
    await reconcileMember(tx, ctx.tenantId, charge.memberId);
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "charge.void",
      entity: "Charge",
      entityId: chargeId,
      before: { status: charge.status, amount: charge.amount },
      after: { status: "VOIDED", reason: cleanReason },
      ip: ctx.ip,
    });
  });
}

// ─────────────────────────────────────────────────────────────
// Pagos
// ─────────────────────────────────────────────────────────────

export const paymentSchema = z.object({
  memberId: z.string().min(1),
  amountCents: z.number().int().positive("El importe debe ser mayor a cero"),
  methodId: z.string().min(1, "Elegí el medio de pago"),
  reference: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
});

export type PaymentInput = z.input<typeof paymentSchema>;

/** Registra un pago dentro de una transacción abierta. Exportado para cobrar al asignar un plan. */
export async function registerPaymentTx(tx: TenantTx, ctx: ServiceContext, input: PaymentInput) {
  const data = paymentSchema.parse(input);
  await lockMember(tx, ctx.tenantId, data.memberId);
  const member = await tx.member.findUnique({ where: { id: data.memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  const method = await tx.paymentMethod.findUnique({ where: { id: data.methodId } });
  if (!method || !method.active) throw new ValidationError("Medio de pago inválido.", { methodId: ["Inválido"] });

  const openSession = await tx.cashSession.findFirst({ where: { status: "OPEN" } });
  if (method.isCash && !openSession) {
    throw new AppError("Para cobrar en efectivo tiene que haber una caja abierta. Abrila desde Caja.", "CASH_CLOSED");
  }

  const receiptNumber = await nextCounter(tx, ctx.tenantId, "receipt");
  const payment = await tx.payment.create({
    data: {
      tenantId: ctx.tenantId,
      memberId: data.memberId,
      amount: centsToDecimalString(data.amountCents),
      methodId: method.id,
      receiptNumber,
      reference: data.reference || null,
      notes: data.notes || null,
      cashSessionId: openSession?.id ?? null,
      createdById: ctx.userId,
    },
  });
  if (openSession) {
    await tx.cashMovement.create({
      data: {
        tenantId: ctx.tenantId,
        sessionId: openSession.id,
        type: "INCOME",
        amount: centsToDecimalString(data.amountCents),
        methodId: method.id,
        concept: `Cobro recibo #${receiptNumber} — ${member.lastName}, ${member.firstName}`,
        paymentId: payment.id,
        createdById: ctx.userId,
      },
    });
  }
  await reconcileMember(tx, ctx.tenantId, data.memberId);
  await tx.notification.create({
    data: {
      tenantId: ctx.tenantId,
      memberId: data.memberId,
      kind: "payment",
      title: "Pago registrado",
      body: `Recibimos tu pago de ${formatMoney(data.amountCents / 100, ctx.settings.currency)} (recibo #${receiptNumber}). ¡Gracias!`,
    },
  });
  await audit(tx, ctx.tenantId, {
    userId: ctx.userId,
    action: "payment.create",
    entity: "Payment",
    entityId: payment.id,
    after: { memberId: data.memberId, amount: data.amountCents / 100, method: method.name, receiptNumber },
    ip: ctx.ip,
  });
  return payment;
}

export async function registerPayment(ctx: ServiceContext, input: PaymentInput) {
  assertCan(ctx, "payments.collect");
  return ctx.db.$transaction((tx) => registerPaymentTx(tx, ctx, input));
}

/**
 * Anula un pago. El pago queda visible como ANULADO, sus imputaciones se liberan y los cargos vuelven a quedar pendientes.
 * Si el pago estaba en una caja abierta se anula su movimiento; si la caja ya cerró y era efectivo,
 * se registra un egreso en la caja actual (hace falta una caja abierta).
 */
export async function voidPayment(ctx: ServiceContext, paymentId: string, reason: string) {
  assertCan(ctx, "payments.void");
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) throw new ValidationError("Indicá el motivo de la anulación.", { reason: ["Requerido"] });
  const payment = await ctx.db.payment.findUnique({ where: { id: paymentId }, include: { method: true, cashSession: true } });
  if (!payment) throw new NotFoundError("Pago no encontrado.");
  if (payment.status === "VOIDED") throw new AppError("El pago ya está anulado.");

  await ctx.db.$transaction(async (tx) => {
    await lockMember(tx, ctx.tenantId, payment.memberId);
    if (payment.cashSession?.status === "OPEN") {
      await tx.cashMovement.updateMany({ where: { paymentId }, data: { voided: true } });
    } else if (payment.cashSession && payment.method.isCash) {
      const open = await tx.cashSession.findFirst({ where: { status: "OPEN" } });
      if (!open) throw new AppError("El pago se cobró en efectivo en una caja ya cerrada: abrí la caja para registrar la devolución.");
      await tx.cashMovement.create({
        data: {
          tenantId: ctx.tenantId,
          sessionId: open.id,
          type: "EXPENSE",
          amount: payment.amount,
          methodId: payment.methodId,
          concept: `Anulación recibo #${payment.receiptNumber}`,
          paymentId,
          createdById: ctx.userId,
        },
      });
    }
    await tx.paymentAllocation.deleteMany({ where: { paymentId } });
    await tx.payment.update({
      where: { id: paymentId },
      data: { status: "VOIDED", voidedAt: new Date(), voidReason: cleanReason, voidedById: ctx.userId },
    });
    await reconcileMember(tx, ctx.tenantId, payment.memberId);
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "payment.void",
      entity: "Payment",
      entityId: paymentId,
      before: { status: "VALID", amount: payment.amount, receiptNumber: payment.receiptNumber },
      after: { status: "VOIDED", reason: cleanReason },
      ip: ctx.ip,
    });
  });
}

/** Movimientos de la cuenta corriente ordenados cronológicamente con saldo acumulado. */
export async function getAccountStatement(db: Db, memberId: string) {
  const [charges, payments] = await Promise.all([
    db.charge.findMany({ where: { memberId }, orderBy: { createdAt: "asc" } }),
    db.payment.findMany({ where: { memberId }, orderBy: { paidAt: "asc" }, include: { method: true } }),
  ]);
  type Line = {
    id: string;
    kind: "charge" | "payment";
    date: Date;
    description: string;
    debitCents: number;
    creditCents: number;
    voided: boolean;
    balanceCents: number;
    ref: (typeof charges)[number] | (typeof payments)[number];
  };
  const lines: Line[] = [
    ...charges.map((c) => ({
      id: c.id,
      kind: "charge" as const,
      date: c.createdAt,
      description: c.description,
      debitCents: toCents(c.amount),
      creditCents: 0,
      voided: c.status === "VOIDED",
      balanceCents: 0,
      ref: c,
    })),
    ...payments.map((p) => ({
      id: p.id,
      kind: "payment" as const,
      date: p.paidAt,
      description: `Pago recibo #${p.receiptNumber} (${p.method.name})`,
      debitCents: 0,
      creditCents: toCents(p.amount),
      voided: p.status === "VOIDED",
      balanceCents: 0,
      ref: p,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
  let balance = 0;
  for (const line of lines) {
    if (!line.voided) balance += line.debitCents - line.creditCents;
    line.balanceCents = balance;
  }
  return lines.reverse();
}
