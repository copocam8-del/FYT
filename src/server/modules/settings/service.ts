import { z } from "zod";
import type { ModuleKey } from "@/generated/prisma/enums";
import { assertCan, type ServiceContext } from "@/server/context";
import { audit, diff } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { buildStorageKey, storage, validateImage } from "@/server/storage";
import { AVAILABLE_MODULES } from "@/config/modules";
import { isHexColor } from "@/lib/color";

/**
 * Configuración por gimnasio (sección 28). Solo settings.manage.
 * Cada cambio queda en la auditoría con el antes y el después.
 */

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const policy = z.enum(["ALLOW", "WARN", "DENY"]);

export const identitySchema = z.object({
  displayName: opt(80),
  primaryColor: z.string().trim().refine(isHexColor, "Color inválido (formato #RRGGBB)"),
  businessName: opt(120),
  taxId: opt(20),
  phone: opt(40),
  whatsapp: opt(40),
  email: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null)
    .refine((v) => !v || z.email().safeParse(v).success, "Email inválido"),
  address: opt(200),
  openingHours: opt(500),
  googleReviewUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => !v || /^https:\/\//.test(v), "Tiene que empezar con https://"),
});

export const rulesSchema = z.object({
  // Acceso
  debtBlockAfterDays: z.coerce.number().int().min(0, "Mínimo 0").max(120, "Máximo 120"),
  expiredAccessPolicy: policy,
  frozenAccessPolicy: policy,
  dueSoonDays: z.coerce.number().int().min(0, "Mínimo 0").max(30, "Máximo 30"),
  inactivityDays: z.coerce.number().int().min(7, "Mínimo 7").max(180, "Máximo 180"),
  maxCapacity: z
    .union([z.literal(""), z.coerce.number().int().min(1, "Mínimo 1").max(10000)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  // Cobranza
  defaultGraceDays: z.coerce.number().int().min(0, "Mínimo 0").max(60, "Máximo 60"),
  autoLateFee: z.boolean(),
  // Portal y credenciales
  memberCanSeePhoto: z.boolean(),
  qrBiometricRequired: z.boolean(),
  printedCredentialEnabled: z.boolean(),
  // Congelamiento
  freezeMaxDaysPerYear: z.coerce.number().int().min(0).max(365),
  freezeMinDays: z.coerce.number().int().min(1).max(180),
  freezeConditions: opt(1000),
});

async function saveSettings(ctx: ServiceContext, data: Record<string, unknown>) {
  const current = await ctx.db.tenantSettings.findUnique({ where: { tenantId: ctx.tenantId } });
  if (!current) throw new NotFoundError("Configuración no encontrada.");
  const changes = diff(current as unknown as Record<string, unknown>, data);
  if (!changes.changed) return;
  await ctx.db.$transaction(async (tx) => {
    await tx.tenantSettings.update({ where: { tenantId: ctx.tenantId }, data });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "settings.update", entity: "TenantSettings", entityId: ctx.tenantId, before: changes.before, after: changes.after, ip: ctx.ip });
  });
}

export async function updateIdentity(ctx: ServiceContext, input: z.input<typeof identitySchema>) {
  assertCan(ctx, "settings.manage");
  await saveSettings(ctx, identitySchema.parse(input));
}

export async function updateRules(ctx: ServiceContext, input: z.input<typeof rulesSchema>) {
  assertCan(ctx, "settings.manage");
  const data = rulesSchema.parse(input);
  if (data.freezeMinDays > data.freezeMaxDaysPerYear && data.freezeMaxDaysPerYear > 0) {
    throw new ValidationError("El mínimo de congelamiento no puede superar el máximo anual.", { freezeMinDays: ["Mayor que el máximo"] });
  }
  await saveSettings(ctx, data);
}

export async function setLogo(ctx: ServiceContext, data: Buffer | null) {
  assertCan(ctx, "settings.manage");
  if (!data) return saveSettings(ctx, { logoFileId: null });
  const mimeType = validateImage(data);
  const storageKey = buildStorageKey(ctx.tenantId, "branding", mimeType);
  await storage.put(storageKey, data);
  const file = await ctx.db.storedFile.create({ data: { tenantId: ctx.tenantId, storageKey, mimeType, size: data.length, createdById: ctx.userId } });
  await saveSettings(ctx, { logoFileId: file.id });
}

/** Activa o desactiva módulos opcionales. Solo se aceptan los módulos disponibles hoy. */
export async function setModules(ctx: ServiceContext, requested: string[]) {
  assertCan(ctx, "settings.manage");
  const available = new Set<string>(AVAILABLE_MODULES.map((m) => m.key));
  const next = [...new Set(requested.filter((k) => available.has(k)))] as ModuleKey[];
  if (next.includes("CAPACITY") && !next.includes("EXIT_TRACKING")) {
    throw new ValidationError("La capacidad máxima necesita el seguimiento de salidas activado.");
  }
  const tenant = await ctx.db.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } });
  // Los módulos no disponibles que ya estuvieran activos (p. ej. por la plataforma) no se tocan desde acá.
  const keep = tenant.enabledModules.filter((k) => !available.has(k));
  const final = [...keep, ...next];
  const before = [...tenant.enabledModules].sort();
  if (JSON.stringify(before) === JSON.stringify([...final].sort())) return;
  await ctx.db.$transaction(async (tx) => {
    await tx.tenant.update({ where: { id: ctx.tenantId }, data: { enabledModules: final } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "modules.update", entity: "Tenant", entityId: ctx.tenantId, before, after: [...final].sort(), ip: ctx.ip });
  });
}

// ─────────────────────────────────────────────────────────────
// Medios de pago y categorías de gastos (se desactivan, no se borran: tienen historial)
// ─────────────────────────────────────────────────────────────

const nameSchema = z.string().trim().min(2, "Requerido").max(60);

export async function savePaymentMethod(ctx: ServiceContext, id: string | null, input: { name: string; isCash: boolean; active: boolean }) {
  assertCan(ctx, "settings.manage");
  const name = nameSchema.parse(input.name);
  const dup = await ctx.db.paymentMethod.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (dup) throw new ValidationError("Ya existe un medio de pago con ese nombre.", { name: ["Repetido"] });
  if (id) {
    const current = await ctx.db.paymentMethod.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Medio de pago no encontrado.");
    if (current.isCash && !input.isCash) {
      const otherCash = await ctx.db.paymentMethod.count({ where: { isCash: true, active: true, id: { not: id } } });
      if (!otherCash) throw new AppError("Tiene que quedar al menos un medio de pago en efectivo (se usa para la caja).");
    }
  }
  await ctx.db.$transaction(async (tx) => {
    const data = { name, isCash: input.isCash, active: input.active };
    const m = id ? await tx.paymentMethod.update({ where: { id }, data }) : await tx.paymentMethod.create({ data: { tenantId: ctx.tenantId, ...data } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "payment_method.update", entity: "PaymentMethod", entityId: m.id, after: data, ip: ctx.ip });
  });
}

export async function saveExpenseCategory(ctx: ServiceContext, id: string | null, input: { name: string; active: boolean }) {
  assertCan(ctx, "settings.manage");
  const name = nameSchema.parse(input.name);
  const dup = await ctx.db.expenseCategory.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (dup) throw new ValidationError("Ya existe una categoría con ese nombre.", { name: ["Repetida"] });
  await ctx.db.$transaction(async (tx) => {
    const data = { name, active: input.active };
    const c = id ? await tx.expenseCategory.update({ where: { id }, data }) : await tx.expenseCategory.create({ data: { tenantId: ctx.tenantId, ...data } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "expense_category.update", entity: "ExpenseCategory", entityId: c.id, after: data, ip: ctx.ip });
  });
}
