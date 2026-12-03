import { z } from "zod";
import type { ModuleKey } from "@/generated/prisma/enums";
import { rawDb } from "@/server/db/raw";
import { DEFAULT_ROLES } from "@/server/auth/permissions";
import { hashPassword } from "@/server/auth/crypto";
import { DEFAULT_EXERCISES } from "@/server/modules/routines/default-exercises";
import { createAuthToken } from "@/server/auth/service";
import { appUrl, isEmailConfigured, sendEmail } from "@/server/email";
import { ValidationError } from "@/server/errors";
import { AVAILABLE_MODULES } from "@/config/modules";

export const DEFAULT_PAYMENT_METHODS = [
  { name: "Efectivo", isCash: true },
  { name: "Transferencia", isCash: false },
  { name: "Tarjeta de débito", isCash: false },
  { name: "Tarjeta de crédito", isCash: false },
  { name: "Mercado Pago", isCash: false },
];

export const DEFAULT_EXPENSE_CATEGORIES = ["Alquiler", "Servicios", "Sueldos", "Mantenimiento", "Equipamiento", "Otros"];

export const provisionTenantSchema = z.object({
  name: z.string().trim().min(2, "Nombre demasiado corto").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones")
    .min(3)
    .max(40),
  ownerFirstName: z.string().trim().min(1).max(60),
  ownerLastName: z.string().trim().min(1).max(60),
  ownerEmail: z.string().trim().toLowerCase().email(),
  /** Si no se indica, el dueño recibe una invitación para crear su contraseña. */
  ownerPassword: z.string().min(8).optional(),
  modules: z.array(z.string()).optional(),
});

export type ProvisionTenantInput = z.input<typeof provisionTenantSchema>;

/**
 * Da de alta un gimnasio cliente con toda su configuración inicial:
 * configuración, roles por defecto, medios de pago, categorías de gasto, biblioteca de ejercicios y usuario dueño.
 * Solo lo usa la administración central de la plataforma (y el seed).
 */
export async function provisionTenant(input: ProvisionTenantInput) {
  const data = provisionTenantSchema.parse(input);
  const passwordHash = data.ownerPassword ? await hashPassword(data.ownerPassword) : null;

  return rawDb.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: data.name,
        slug: data.slug,
        enabledModules: (data.modules ?? []) as ModuleKey[],
      },
    });
    const tenantId = tenant.id;

    await tx.tenantSettings.create({ data: { tenantId, displayName: data.name } });

    const roles = await Promise.all(
      DEFAULT_ROLES.map((r) =>
        tx.role.create({
          data: { tenantId, key: r.key, name: r.name, isOwner: r.isOwner ?? false, permissions: [...r.permissions] },
        }),
      ),
    );
    const ownerRole = roles.find((r) => r.isOwner)!;

    await tx.paymentMethod.createMany({ data: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m, tenantId })) });
    await tx.expenseCategory.createMany({ data: DEFAULT_EXPENSE_CATEGORIES.map((name) => ({ name, tenantId })) });
    await tx.exercise.createMany({ data: DEFAULT_EXERCISES.map((e) => ({ ...e, tenantId })) });

    const existingUser = await tx.user.findUnique({ where: { email: data.ownerEmail } });
    const user =
      existingUser ??
      (await tx.user.create({
        data: {
          email: data.ownerEmail,
          name: `${data.ownerFirstName} ${data.ownerLastName}`,
          passwordHash,
        },
      }));

    const owner = await tx.employee.create({
      data: {
        tenantId,
        userId: user.id,
        roleId: ownerRole.id,
        firstName: data.ownerFirstName,
        lastName: data.ownerLastName,
        email: data.ownerEmail,
        position: "Dueño",
      },
    });

    await tx.auditLog.create({
      data: { tenantId, action: "tenant.create", entity: "Tenant", entityId: tenantId, after: { name: data.name, slug: data.slug } },
    });

    return { tenant, owner, user, needsInvite: !user.passwordHash };
  });
}

// ─────────────────────────────────────────────────────────────
// Administración central (dueño del software). Opera con rawDb porque abarca a todos los gimnasios:
// cada función recibe el id del gimnasio explícitamente y solo la llaman rutas protegidas por requirePlatformAdmin.
// ─────────────────────────────────────────────────────────────

export async function listTenantsForPlatform() {
  const tenants = await rawDb.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: { settings: { select: { displayName: true } }, _count: { select: { members: { where: { status: "ACTIVE" } }, employees: { where: { active: true } } } } },
  });
  const lastActivity = await rawDb.accessLog.groupBy({ by: ["tenantId"], _max: { checkInAt: true } });
  return tenants.map((t) => ({ ...t, lastCheckIn: lastActivity.find((a) => a.tenantId === t.id)?._max.checkInAt ?? null }));
}

export async function createTenantFromPlatform(adminUserId: string, input: ProvisionTenantInput) {
  const data = provisionTenantSchema.parse({ ...input, ownerPassword: undefined });
  if (await rawDb.tenant.findUnique({ where: { slug: data.slug } })) {
    throw new ValidationError("Ese identificador ya está en uso.", { slug: ["En uso"] });
  }
  const available = new Set<string>(AVAILABLE_MODULES.map((m) => m.key));
  const result = await provisionTenant({ ...data, modules: (data.modules ?? []).filter((m) => available.has(m)) });
  await rawDb.auditLog.updateMany({ where: { tenantId: result.tenant.id, action: "tenant.create" }, data: { userId: adminUserId } });
  let link = appUrl("/login");
  if (result.needsInvite) {
    link = appUrl(`/activar/${await createAuthToken(result.user.id, "INVITE")}`);
    await sendEmail({
      to: result.user.email,
      subject: `Tu gimnasio ${data.name} ya está listo`,
      text: `Hola ${data.ownerFirstName},\n\nYa podés empezar a usar el sistema para ${data.name}. Creá tu contraseña acá (vence en 7 días):\n${link}`,
    });
  } else {
    await sendEmail({ to: result.user.email, subject: `Tu gimnasio ${data.name} ya está listo`, text: `Hola ${data.ownerFirstName}, ya podés gestionar ${data.name} entrando con tu cuenta en ${link}` });
  }
  return { tenant: result.tenant, link, emailSent: isEmailConfigured() };
}

export async function setTenantStatus(adminUserId: string, tenantId: string, status: "ACTIVE" | "SUSPENDED") {
  const tenant = await rawDb.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  if (tenant.status === status) return;
  await rawDb.$transaction(async (tx) => {
    await tx.tenant.update({ where: { id: tenantId }, data: { status } });
    await tx.auditLog.create({ data: { tenantId, userId: adminUserId, action: status === "SUSPENDED" ? "tenant.suspend" : "tenant.activate", entity: "Tenant", entityId: tenantId } });
    // Suspender corta las sesiones abiertas del gimnasio (personal y socios). Los datos se conservan.
    if (status === "SUSPENDED") await tx.session.deleteMany({ where: { tenantId } });
  });
}

export async function setTenantModulesFromPlatform(adminUserId: string, tenantId: string, requested: string[]) {
  const available = new Set<string>(AVAILABLE_MODULES.map((m) => m.key));
  const next = [...new Set(requested.filter((k) => available.has(k)))] as ModuleKey[];
  if (next.includes("CAPACITY") && !next.includes("EXIT_TRACKING")) next.push("EXIT_TRACKING");
  const tenant = await rawDb.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const final = [...tenant.enabledModules.filter((k) => !available.has(k)), ...next];
  await rawDb.$transaction(async (tx) => {
    await tx.tenant.update({ where: { id: tenantId }, data: { enabledModules: final } });
    await tx.auditLog.create({ data: { tenantId, userId: adminUserId, action: "modules.update", entity: "Tenant", entityId: tenantId, before: tenant.enabledModules, after: final } });
  });
}
