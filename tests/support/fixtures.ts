import { provisionTenant } from "@/server/modules/platform/tenants";
import { loadStaffContext, type ServiceContext } from "@/server/context";
import { rawDb } from "@/server/db/raw";
import { hashPassword } from "@/server/auth/crypto";

let seq = 0;

export async function createGym(name: string, modules: string[] = []) {
  seq += 1;
  const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${seq}`;
  const { tenant, user } = await provisionTenant({
    name,
    slug,
    ownerFirstName: "Dueño",
    ownerLastName: name,
    ownerEmail: `owner-${slug}@test.local`,
    ownerPassword: "password123",
    modules,
  });
  const ctx = await loadStaffContext(user.id, tenant.id);
  if (!ctx) throw new Error("No se pudo crear el contexto del dueño");
  return { tenant, owner: user, ctx };
}

/** Crea un empleado con el rol indicado (por key) y devuelve su contexto. */
export async function createStaff(ownerCtx: ServiceContext, roleKey: string, email?: string): Promise<ServiceContext> {
  seq += 1;
  const role = await rawDb.role.findFirstOrThrow({ where: { tenantId: ownerCtx.tenantId, key: roleKey } });
  const user = await rawDb.user.create({
    data: {
      email: email ?? `${roleKey}-${seq}@test.local`,
      name: `${roleKey} ${seq}`,
      passwordHash: await hashPassword("password123"),
    },
  });
  await rawDb.employee.create({
    data: { tenantId: ownerCtx.tenantId, userId: user.id, roleId: role.id, firstName: roleKey, lastName: String(seq) },
  });
  const ctx = await loadStaffContext(user.id, ownerCtx.tenantId);
  if (!ctx) throw new Error("No se pudo crear el contexto del empleado");
  return ctx;
}
