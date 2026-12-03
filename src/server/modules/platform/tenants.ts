import { z } from "zod";
import type { ModuleKey } from "@/generated/prisma/enums";
import { rawDb } from "@/server/db/raw";
import { DEFAULT_ROLES } from "@/server/auth/permissions";
import { hashPassword } from "@/server/auth/crypto";
import { DEFAULT_EXERCISES } from "@/server/modules/routines/default-exercises";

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
