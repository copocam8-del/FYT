import { z } from "zod";
import type { DurationUnit } from "@/generated/prisma/enums";
import { assertCan, type ServiceContext } from "@/server/context";
import { audit, diff } from "@/server/audit";
import { NotFoundError } from "@/server/errors";
import { centsToDecimalString, parseMoneyInput, toCents } from "@/lib/money";
import { addDays, addMonths } from "@/lib/dates";

const money = (required: boolean) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((v, c) => {
      if (v === undefined || v === "") {
        if (required) c.addIssue({ code: "custom", message: "Requerido" });
        return null;
      }
      const cents = typeof v === "number" ? Math.round(v * 100) : parseMoneyInput(v);
      if (cents === null || cents < 0) {
        c.addIssue({ code: "custom", message: "Importe inválido" });
        return null;
      }
      return cents;
    });

export const planInputSchema = z.object({
  name: z.string().trim().min(2, "Requerido").max(80),
  description: z.string().trim().max(500).optional().transform((v) => v || null),
  priceCents: money(true),
  durationValue: z.coerce.number().int().min(1, "Mínimo 1").max(365),
  durationUnit: z.enum(["DAY", "WEEK", "MONTH"]),
  /** Vacío = usa la tolerancia por defecto del gimnasio (N2). */
  graceDays: z
    .union([z.literal(""), z.null(), z.coerce.number().int().min(0, "Mínimo 0").max(60, "Máximo 60")])
    .optional()
    .transform((v) => (v === "" || v === undefined || v === null ? null : v)),
  lateFeeCents: money(false),
  conditions: z.string().trim().max(1000).optional().transform((v) => v || null),
  isTrial: z.coerce.boolean().default(false),
  active: z.coerce.boolean().default(true),
});

export type PlanInput = z.input<typeof planInputSchema>;

/** Fecha de vencimiento (inclusive) de un período que empieza en `start`. Ej.: mensual desde 15/01 → 14/02. */
export function computeEndDate(start: Date, value: number, unit: DurationUnit): Date {
  const next = unit === "MONTH" ? addMonths(start, value) : addDays(start, unit === "WEEK" ? value * 7 : value);
  return addDays(next, -1);
}

export function durationLabel(value: number, unit: DurationUnit): string {
  if (unit === "DAY") return value === 1 ? "1 día" : `${value} días`;
  if (unit === "WEEK") return value === 1 ? "1 semana" : value === 2 ? "Quincenal" : `${value} semanas`;
  return value === 1 ? "Mensual" : `${value} meses`;
}

function toDbData(data: z.output<typeof planInputSchema>) {
  return {
    name: data.name,
    description: data.description,
    price: centsToDecimalString(data.priceCents ?? 0),
    durationValue: data.durationValue,
    durationUnit: data.durationUnit,
    graceDays: data.graceDays,
    lateFee: data.lateFeeCents ? centsToDecimalString(data.lateFeeCents) : null,
    conditions: data.conditions,
    isTrial: data.isTrial,
    active: data.active,
  };
}

export async function createPlan(ctx: ServiceContext, input: PlanInput) {
  assertCan(ctx, "plans.manage");
  const data = planInputSchema.parse(input);
  return ctx.db.$transaction(async (tx) => {
    const plan = await tx.plan.create({ data: { tenantId: ctx.tenantId, ...toDbData(data) } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "plan.create", entity: "Plan", entityId: plan.id, after: toDbData(data), ip: ctx.ip });
    return plan;
  });
}

/** Editar un plan NO cambia el precio de membresías ya asignadas (cada una guarda su precio). */
export async function updatePlan(ctx: ServiceContext, planId: string, input: PlanInput) {
  assertCan(ctx, "plans.manage");
  const data = planInputSchema.parse(input);
  const plan = await ctx.db.plan.findUnique({ where: { id: planId } });
  if (!plan) throw new NotFoundError("Plan no encontrado.");
  const next = toDbData(data);
  const before = { ...plan, price: centsToDecimalString(toCents(plan.price)), lateFee: plan.lateFee ? centsToDecimalString(toCents(plan.lateFee)) : null };
  const changes = diff(before as unknown as Record<string, unknown>, next);
  if (!changes.changed) return plan;
  return ctx.db.$transaction(async (tx) => {
    const updated = await tx.plan.update({ where: { id: planId }, data: next });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "plan.update",
      entity: "Plan",
      entityId: planId,
      before: changes.before,
      after: changes.after,
      ip: ctx.ip,
    });
    return updated;
  });
}

export async function listPlans(ctx: ServiceContext, opts: { includeInactive?: boolean } = {}) {
  const trials = ctx.modules.has("TRIALS");
  return ctx.db.plan.findMany({
    where: {
      ...(opts.includeInactive ? {} : { active: true }),
      ...(trials ? {} : { isTrial: false }),
    },
    orderBy: [{ active: "desc" }, { isTrial: "asc" }, { price: "asc" }],
    include: { _count: { select: { memberships: true } } },
  });
}
