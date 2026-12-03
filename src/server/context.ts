import type { ModuleKey } from "@/generated/prisma/enums";
import type { TenantSettings } from "@/generated/prisma/client";
import { rawDb } from "@/server/db/raw";
import { tenantDb, type TenantDb } from "@/server/db/tenant";
import { ALL_PERMISSIONS, isPermission, type Permission } from "@/server/auth/permissions";
import { ForbiddenError, NotFoundError } from "@/server/errors";

/**
 * Contexto con el que trabaja todo servicio de un gimnasio.
 * El tenantId sale SIEMPRE de la sesión autenticada.
 */
export type ServiceContext = {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  userId: string | null;
  employeeId: string | null;
  employeeName: string;
  roleName: string;
  isOwner: boolean;
  permissions: ReadonlySet<Permission>;
  modules: ReadonlySet<ModuleKey>;
  settings: TenantSettings;
  db: TenantDb;
  ip?: string | null;
};

export function can(ctx: Pick<ServiceContext, "permissions">, permission: Permission): boolean {
  return ctx.permissions.has(permission);
}

export function assertCan(ctx: Pick<ServiceContext, "permissions">, permission: Permission) {
  if (!can(ctx, permission)) throw new ForbiddenError();
}

export function hasModule(ctx: Pick<ServiceContext, "modules">, key: ModuleKey): boolean {
  return ctx.modules.has(key);
}

export function assertModule(ctx: Pick<ServiceContext, "modules">, key: ModuleKey) {
  // Un módulo desactivado se comporta como inexistente.
  if (!hasModule(ctx, key)) throw new NotFoundError("Esta sección no está disponible.");
}

/**
 * Arma el contexto de un empleado en un gimnasio, validando que:
 * el gimnasio esté activo, el usuario esté habilitado y sea empleado activo con rol.
 * Devuelve null si no corresponde el acceso.
 */
export async function loadStaffContext(userId: string, tenantId: string): Promise<ServiceContext | null> {
  const employee = await rawDb.employee.findFirst({
    where: { userId, tenantId, active: true, user: { disabled: false } },
    include: { role: true, tenant: { include: { settings: true } } },
  });
  if (!employee || !employee.role || employee.tenant.status !== "ACTIVE" || !employee.tenant.settings) return null;

  // El Dueño tiene siempre todos los permisos (incluidos los que se agreguen en versiones futuras).
  const permissions = new Set<Permission>(employee.role.isOwner ? ALL_PERMISSIONS : employee.role.permissions.filter(isPermission));
  return {
    tenantId,
    tenantName: employee.tenant.settings.displayName || employee.tenant.name,
    tenantSlug: employee.tenant.slug,
    userId,
    employeeId: employee.id,
    employeeName: `${employee.firstName} ${employee.lastName}`,
    roleName: employee.role.name,
    isOwner: employee.role.isOwner,
    permissions,
    modules: new Set(employee.tenant.enabledModules),
    settings: employee.tenant.settings,
    db: tenantDb(tenantId),
  };
}

/** Contexto del socio en el portal. */
/**
 * Contexto "Sistema" para tareas automáticas (recargos, cierres). Actúa sobre UN gimnasio, con el mismo
 * cliente filtrado por tenant que el resto; en la auditoría figura sin usuario ("Sistema").
 */
export async function loadSystemContext(tenantId: string): Promise<ServiceContext | null> {
  const tenant = await rawDb.tenant.findUnique({ where: { id: tenantId }, include: { settings: true } });
  if (!tenant || tenant.status !== "ACTIVE" || !tenant.settings) return null;
  return {
    tenantId,
    tenantName: tenant.settings.displayName || tenant.name,
    tenantSlug: tenant.slug,
    userId: null,
    employeeId: null,
    employeeName: "Sistema",
    roleName: "Sistema",
    isOwner: false,
    permissions: new Set<Permission>(ALL_PERMISSIONS),
    modules: new Set(tenant.enabledModules),
    settings: tenant.settings,
    db: tenantDb(tenantId),
  };
}

export type MemberContext = {
  tenantId: string;
  tenantName: string;
  userId: string;
  memberId: string;
  modules: ReadonlySet<ModuleKey>;
  settings: TenantSettings;
  db: TenantDb;
};

export async function loadMemberContext(userId: string, tenantId: string): Promise<MemberContext | null> {
  const member = await rawDb.member.findFirst({
    where: { userId, tenantId, status: "ACTIVE", user: { disabled: false } },
    include: { tenant: { include: { settings: true } } },
  });
  if (!member || member.tenant.status !== "ACTIVE" || !member.tenant.settings) return null;
  return {
    tenantId,
    tenantName: member.tenant.settings.displayName || member.tenant.name,
    userId,
    memberId: member.id,
    modules: new Set(member.tenant.enabledModules),
    settings: member.tenant.settings,
    db: tenantDb(tenantId),
  };
}
