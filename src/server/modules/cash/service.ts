import { z } from "zod";
import type { CashMovementType } from "@/generated/prisma/enums";
import { assertCan, type ServiceContext } from "@/server/context";
import type { TenantDb, TenantTx } from "@/server/db/tenant";
import { audit } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { centsToDecimalString, parseMoneyInput, toCents } from "@/lib/money";
import { parseCalendarDate, todayInTz } from "@/lib/dates";

/**
 * CAJA (sección 12)
 *
 * Una caja abierta por gimnasio a la vez. El efectivo ESPERADO al cierre es:
 *   apertura + ingresos en efectivo + depósitos − egresos en efectivo − retiros
 * Los cobros con otros medios quedan asociados a la caja (para el resumen del turno) pero no suman al efectivo.
 */

type Db = TenantDb | TenantTx;

function parseAmount(raw: string | number | undefined, field: string): number {
  const cents = typeof raw === "number" ? Math.round(raw * 100) : parseMoneyInput(raw ?? "");
  if (cents === null || cents < 0) throw new ValidationError("Importe inválido.", { [field]: ["Inválido"] });
  return cents;
}

export async function getOpenSession(db: Db) {
  return db.cashSession.findFirst({ where: { status: "OPEN" } });
}

export type SessionTotals = {
  openingCents: number;
  cashIncomeCents: number;
  cashExpenseCents: number;
  withdrawalsCents: number;
  depositsCents: number;
  expectedCashCents: number;
  /** Cobros por medio de pago (todos los medios). */
  byMethod: { name: string; isCash: boolean; incomeCents: number; expenseCents: number }[];
};

export async function computeSessionTotals(db: Db, sessionId: string): Promise<SessionTotals> {
  const session = await db.cashSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new NotFoundError("Caja no encontrada.");
  const movements = await db.cashMovement.findMany({
    where: { sessionId, voided: false },
    include: { method: true },
  });
  const t = { cashIncomeCents: 0, cashExpenseCents: 0, withdrawalsCents: 0, depositsCents: 0 };
  const byMethod = new Map<string, SessionTotals["byMethod"][number]>();
  for (const m of movements) {
    const cents = toCents(m.amount);
    const isCash = !m.method || m.method.isCash;
    if (m.type === "WITHDRAWAL") t.withdrawalsCents += cents;
    else if (m.type === "DEPOSIT") t.depositsCents += cents;
    else if (isCash && m.type === "INCOME") t.cashIncomeCents += cents;
    else if (isCash && m.type === "EXPENSE") t.cashExpenseCents += cents;
    if (m.type === "INCOME" || m.type === "EXPENSE") {
      const name = m.method?.name ?? "Efectivo";
      const row = byMethod.get(name) ?? { name, isCash, incomeCents: 0, expenseCents: 0 };
      if (m.type === "INCOME") row.incomeCents += cents;
      else row.expenseCents += cents;
      byMethod.set(name, row);
    }
  }
  const openingCents = toCents(session.openingAmount);
  return {
    openingCents,
    ...t,
    expectedCashCents: openingCents + t.cashIncomeCents + t.depositsCents - t.cashExpenseCents - t.withdrawalsCents,
    byMethod: [...byMethod.values()],
  };
}

export async function openCash(ctx: ServiceContext, input: { openingAmount: string | number; notes?: string }) {
  assertCan(ctx, "cash.operate");
  const openingCents = parseAmount(input.openingAmount, "openingAmount");
  return ctx.db.$transaction(async (tx) => {
    // Bloqueo del gimnasio para evitar dos aperturas simultáneas.
    await tx.$queryRaw`SELECT "tenantId" FROM "TenantSettings" WHERE "tenantId" = ${ctx.tenantId} FOR UPDATE`;
    if (await getOpenSession(tx)) throw new AppError("Ya hay una caja abierta.");
    const session = await tx.cashSession.create({
      data: {
        tenantId: ctx.tenantId,
        openingAmount: centsToDecimalString(openingCents),
        openedById: ctx.userId,
        notes: input.notes?.trim() || null,
      },
    });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "cash.open", entity: "CashSession", entityId: session.id, after: { opening: openingCents / 100 }, ip: ctx.ip });
    return session;
  });
}

export async function closeCash(ctx: ServiceContext, input: { countedAmount: string | number; notes?: string }) {
  assertCan(ctx, "cash.operate");
  const countedCents = parseAmount(input.countedAmount, "countedAmount");
  return ctx.db.$transaction(async (tx) => {
    const session = await getOpenSession(tx);
    if (!session) throw new AppError("No hay una caja abierta.");
    const totals = await computeSessionTotals(tx, session.id);
    const differenceCents = countedCents - totals.expectedCashCents;
    const closed = await tx.cashSession.update({
      where: { id: session.id },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedById: ctx.userId,
        expectedAmount: centsToDecimalString(totals.expectedCashCents),
        countedAmount: centsToDecimalString(countedCents),
        difference: centsToDecimalString(differenceCents),
        notes: [session.notes, input.notes?.trim()].filter(Boolean).join("\n") || null,
      },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "cash.close",
      entity: "CashSession",
      entityId: session.id,
      after: { expected: totals.expectedCashCents / 100, counted: countedCents / 100, difference: differenceCents / 100 },
      ip: ctx.ip,
    });
    return { session: closed, totals, differenceCents };
  });
}

export const movementSchema = z.object({
  type: z.enum(["WITHDRAWAL", "DEPOSIT", "INCOME", "EXPENSE"]),
  amount: z.string().min(1, "Requerido"),
  concept: z.string().trim().min(2, "Indicá el concepto").max(200),
});

/** Movimiento manual de caja: retiro, depósito u otro ingreso/egreso en efectivo. */
export async function addCashMovement(ctx: ServiceContext, input: z.input<typeof movementSchema>) {
  assertCan(ctx, "cash.operate");
  const data = movementSchema.parse(input);
  const cents = parseAmount(data.amount, "amount");
  if (cents === 0) throw new ValidationError("El importe debe ser mayor a cero.", { amount: ["Inválido"] });
  return ctx.db.$transaction(async (tx) => {
    const session = await getOpenSession(tx);
    if (!session) throw new AppError("No hay una caja abierta.");
    const cash = await tx.paymentMethod.findFirst({ where: { isCash: true, active: true } });
    const movement = await tx.cashMovement.create({
      data: {
        tenantId: ctx.tenantId,
        sessionId: session.id,
        type: data.type as CashMovementType,
        amount: centsToDecimalString(cents),
        methodId: cash?.id ?? null,
        concept: data.concept,
        createdById: ctx.userId,
      },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "cash.movement",
      entity: "CashMovement",
      entityId: movement.id,
      after: { type: data.type, amount: cents / 100, concept: data.concept },
      ip: ctx.ip,
    });
    return movement;
  });
}

// ─────────────────────────────────────────────────────────────
// Gastos
// ─────────────────────────────────────────────────────────────

export const expenseSchema = z.object({
  categoryId: z.string().min(1, "Elegí una categoría"),
  amount: z.string().min(1, "Requerido"),
  date: z.string().optional(),
  description: z.string().trim().min(2, "Describí el gasto").max(300),
  paidFromCash: z.coerce.boolean().default(false),
});

export async function createExpense(ctx: ServiceContext, input: z.input<typeof expenseSchema>) {
  assertCan(ctx, "expenses.manage");
  const data = expenseSchema.parse(input);
  const cents = parseAmount(data.amount, "amount");
  if (cents === 0) throw new ValidationError("El importe debe ser mayor a cero.", { amount: ["Inválido"] });
  const date = data.date ? parseCalendarDate(data.date) : todayInTz(ctx.settings.timezone);
  if (!date) throw new ValidationError("Fecha inválida.", { date: ["Inválida"] });
  const category = await ctx.db.expenseCategory.findUnique({ where: { id: data.categoryId } });
  if (!category) throw new ValidationError("Categoría inválida.", { categoryId: ["Inválida"] });

  return ctx.db.$transaction(async (tx) => {
    let sessionId: string | null = null;
    if (data.paidFromCash) {
      const session = await getOpenSession(tx);
      if (!session) throw new AppError("Para pagar con efectivo de la caja tiene que haber una caja abierta.");
      sessionId = session.id;
    }
    const expense = await tx.expense.create({
      data: {
        tenantId: ctx.tenantId,
        categoryId: category.id,
        amount: centsToDecimalString(cents),
        date,
        description: data.description,
        paidFromCash: data.paidFromCash,
        cashSessionId: sessionId,
        createdById: ctx.userId,
      },
    });
    if (sessionId) {
      const cash = await tx.paymentMethod.findFirst({ where: { isCash: true, active: true } });
      await tx.cashMovement.create({
        data: {
          tenantId: ctx.tenantId,
          sessionId,
          type: "EXPENSE",
          amount: centsToDecimalString(cents),
          methodId: cash?.id ?? null,
          concept: `Gasto: ${category.name} — ${data.description}`,
          expenseId: expense.id,
          createdById: ctx.userId,
        },
      });
    }
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "expense.create",
      entity: "Expense",
      entityId: expense.id,
      after: { category: category.name, amount: cents / 100, description: data.description, paidFromCash: data.paidFromCash },
      ip: ctx.ip,
    });
    return expense;
  });
}

export async function voidExpense(ctx: ServiceContext, expenseId: string, reason: string) {
  assertCan(ctx, "expenses.manage");
  if (reason.trim().length < 3) throw new ValidationError("Indicá el motivo.", { reason: ["Requerido"] });
  const expense = await ctx.db.expense.findUnique({ where: { id: expenseId }, include: { cashSession: true } });
  if (!expense) throw new NotFoundError("Gasto no encontrado.");
  if (expense.voidedAt) throw new AppError("El gasto ya está anulado.");
  await ctx.db.$transaction(async (tx) => {
    if (expense.cashSession?.status === "OPEN") {
      await tx.cashMovement.updateMany({ where: { expenseId }, data: { voided: true } });
    } else if (expense.cashSession) {
      const open = await getOpenSession(tx);
      if (!open) throw new AppError("El gasto salió de una caja ya cerrada: abrí la caja para registrar el reingreso del efectivo.");
      await tx.cashMovement.create({
        data: {
          tenantId: ctx.tenantId,
          sessionId: open.id,
          type: "INCOME",
          amount: expense.amount,
          concept: `Anulación de gasto: ${expense.description}`,
          expenseId,
          createdById: ctx.userId,
        },
      });
    }
    await tx.expense.update({ where: { id: expenseId }, data: { voidedAt: new Date(), voidReason: reason.trim() } });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "expense.void",
      entity: "Expense",
      entityId: expenseId,
      before: { amount: expense.amount },
      after: { voided: true, reason },
      ip: ctx.ip,
    });
  });
}
