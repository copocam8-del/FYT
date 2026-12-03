import { z } from "zod";
import { rawDb } from "@/server/db/raw";
import { assertCan, type ServiceContext } from "@/server/context";
import { audit, diff } from "@/server/audit";
import { AppError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { createAuthToken, findOrCreateUser } from "@/server/auth/service";
import { isPermission, VISIBLE_PERMISSIONS, type Permission } from "@/server/auth/permissions";
import { appUrl, isEmailConfigured, sendEmail } from "@/server/email";
import { parseCalendarDate } from "@/lib/dates";
import { centsToDecimalString, parseMoneyInput } from "@/lib/money";

/**
 * Personal del gimnasio y roles (sección 11).
 * Reglas de seguridad:
 *  - Solo quien tiene staff.manage administra personal y roles.
 *  - El rol "Dueño" no se edita y solo otro dueño puede asignarlo o quitarlo.
 *  - Nadie se desactiva a sí mismo ni deja al gimnasio sin dueños activos.
 *  - Desactivar a un empleado le corta el acceso al instante (el contexto se recalcula en cada request).
 */

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const employeeSchema = z.object({
  firstName: z.string().trim().min(1, "Requerido").max(60),
  lastName: z.string().trim().min(1, "Requerido").max(60),
  dni: opt(20),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .transform((v) => v || null)
    .refine((v) => !v || z.email().safeParse(v).success, "Email inválido"),
  phone: opt(40),
  position: opt(60),
  hireDate: opt(10),
  salary: opt(20),
  schedule: opt(300),
  notes: opt(1000),
  roleId: z.string().optional().transform((v) => v || null),
});

export type EmployeeInput = z.input<typeof employeeSchema>;

function toData(d: z.output<typeof employeeSchema>) {
  const salaryCents = d.salary ? parseMoneyInput(d.salary) : null;
  if (d.salary && salaryCents === null) throw new ValidationError("Sueldo inválido.", { salary: ["Importe inválido"] });
  return {
    firstName: d.firstName,
    lastName: d.lastName,
    dni: d.dni,
    email: d.email,
    phone: d.phone,
    position: d.position,
    hireDate: parseCalendarDate(d.hireDate),
    salary: salaryCents === null ? null : centsToDecimalString(salaryCents),
    schedule: d.schedule,
    notes: d.notes,
    roleId: d.roleId,
  };
}

async function assertRoleAssignable(ctx: ServiceContext, roleId: string | null) {
  if (!roleId) return;
  const role = await ctx.db.role.findUnique({ where: { id: roleId } });
  if (!role) throw new ValidationError("Rol inválido.", { roleId: ["Rol inválido"] });
  if (role.isOwner && !ctx.isOwner) throw new ForbiddenError("Solo un dueño puede asignar el rol de dueño.");
}

async function activeOwnerCount(ctx: ServiceContext, excludeEmployeeId?: string) {
  return ctx.db.employee.count({ where: { active: true, role: { isOwner: true }, ...(excludeEmployeeId ? { id: { not: excludeEmployeeId } } : {}) } });
}

export async function createEmployee(ctx: ServiceContext, input: EmployeeInput) {
  assertCan(ctx, "staff.manage");
  const data = toData(employeeSchema.parse(input));
  await assertRoleAssignable(ctx, data.roleId);
  return ctx.db.$transaction(async (tx) => {
    const e = await tx.employee.create({ data: { tenantId: ctx.tenantId, ...data } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "employee.create", entity: "Employee", entityId: e.id, after: { ...data, salary: data.salary }, ip: ctx.ip });
    return e;
  });
}

export async function updateEmployee(ctx: ServiceContext, employeeId: string, input: EmployeeInput) {
  assertCan(ctx, "staff.manage");
  const current = await ctx.db.employee.findUnique({ where: { id: employeeId }, include: { role: true } });
  if (!current) throw new NotFoundError("Empleado no encontrado.");
  const data = toData(employeeSchema.parse(input));
  if (current.roleId !== data.roleId) {
    if (current.role?.isOwner && !ctx.isOwner) throw new ForbiddenError("Solo un dueño puede cambiarle el rol a otro dueño.");
    if (current.role?.isOwner && current.active && (await activeOwnerCount(ctx, employeeId)) === 0) {
      throw new AppError("El gimnasio tiene que tener al menos un dueño activo.");
    }
    await assertRoleAssignable(ctx, data.roleId);
  }
  const before = { ...current, salary: current.salary ? centsToDecimalString(Math.round(Number(current.salary) * 100)) : null };
  const changes = diff(before as unknown as Record<string, unknown>, data);
  if (!changes.changed) return current;
  return ctx.db.$transaction(async (tx) => {
    const e = await tx.employee.update({ where: { id: employeeId }, data });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "employee.update", entity: "Employee", entityId: employeeId, before: changes.before, after: changes.after, ip: ctx.ip });
    return e;
  });
}

export async function setEmployeeActive(ctx: ServiceContext, employeeId: string, active: boolean) {
  assertCan(ctx, "staff.manage");
  const e = await ctx.db.employee.findUnique({ where: { id: employeeId }, include: { role: true } });
  if (!e) throw new NotFoundError("Empleado no encontrado.");
  if (e.active === active) return;
  if (!active) {
    if (e.id === ctx.employeeId) throw new AppError("No podés desactivarte a vos mismo.");
    if (e.role?.isOwner && !ctx.isOwner) throw new ForbiddenError("Solo un dueño puede desactivar a otro dueño.");
    if (e.role?.isOwner && (await activeOwnerCount(ctx, e.id)) === 0) throw new AppError("El gimnasio tiene que tener al menos un dueño activo.");
  }
  await ctx.db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: employeeId }, data: { active } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: active ? "employee.activate" : "employee.deactivate", entity: "Employee", entityId: employeeId, ip: ctx.ip });
  });
  // Corta las sesiones del panel de ESTE gimnasio (no toca su acceso como socio ni a otros gimnasios).
  if (!active && e.userId) await rawDb.session.deleteMany({ where: { userId: e.userId, tenantId: ctx.tenantId, context: "STAFF" } });
}

/** Da acceso al panel: vincula (o crea) el usuario por email y envía la invitación. */
export async function inviteEmployee(ctx: ServiceContext, employeeId: string) {
  assertCan(ctx, "staff.manage");
  const e = await ctx.db.employee.findUnique({ where: { id: employeeId } });
  if (!e) throw new NotFoundError("Empleado no encontrado.");
  if (!e.active) throw new AppError("El empleado está inactivo.");
  if (!e.email) throw new ValidationError("Cargá el email del empleado para darle acceso.", { email: ["Requerido"] });
  if (!e.roleId) throw new ValidationError("Asignale un rol antes de darle acceso.", { roleId: ["Requerido"] });
  const user = await findOrCreateUser(e.email, `${e.firstName} ${e.lastName}`);
  const taken = await ctx.db.employee.findFirst({ where: { userId: user.id, id: { not: e.id } } });
  if (taken) throw new AppError("Ese email ya está vinculado a otro empleado de este gimnasio.");
  await ctx.db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { userId: user.id } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "employee.invite", entity: "Employee", entityId: e.id, after: { email: e.email }, ip: ctx.ip });
  });
  if (user.passwordHash) {
    await sendEmail({ to: user.email, subject: `${ctx.tenantName}: ya tenés acceso al panel`, text: `Hola ${e.firstName}, ya podés entrar al panel de ${ctx.tenantName} con tu email y contraseña en ${appUrl("/login")}` });
    return { link: appUrl("/login"), alreadyHadAccount: true, emailSent: isEmailConfigured() };
  }
  const token = await createAuthToken(user.id, "INVITE");
  const link = appUrl(`/activar/${token}`);
  await sendEmail({ to: user.email, subject: `Invitación al panel de ${ctx.tenantName}`, text: `Hola ${e.firstName},\n\nTe dieron acceso al panel de ${ctx.tenantName}. Creá tu contraseña acá (vence en 7 días):\n${link}` });
  return { link, alreadyHadAccount: false, emailSent: isEmailConfigured() };
}

// ─────────────────────────────────────────────────────────────
// Roles
// ─────────────────────────────────────────────────────────────

export const roleSchema = z.object({
  name: z.string().trim().min(2, "Requerido").max(60),
  permissions: z.array(z.string()).transform((list) => [...new Set(list.filter(isPermission))] as Permission[]),
});

export async function createRole(ctx: ServiceContext, input: z.input<typeof roleSchema>) {
  assertCan(ctx, "staff.manage");
  const data = roleSchema.parse(input);
  const key = `custom-${Date.now().toString(36)}`;
  return ctx.db.$transaction(async (tx) => {
    const role = await tx.role.create({ data: { tenantId: ctx.tenantId, key, name: data.name, permissions: data.permissions } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "role.create", entity: "Role", entityId: role.id, after: data, ip: ctx.ip });
    return role;
  });
}

/**
 * Actualiza nombre y permisos visibles. Los permisos de módulos futuros que el rol ya tenía se conservan
 * (no aparecen en el editor, así que no se pueden haber quitado a propósito).
 */
export async function updateRole(ctx: ServiceContext, roleId: string, input: z.input<typeof roleSchema>) {
  assertCan(ctx, "staff.manage");
  const role = await ctx.db.role.findUnique({ where: { id: roleId } });
  if (!role) throw new NotFoundError("Rol no encontrado.");
  if (role.isOwner) throw new AppError("El rol Dueño tiene todos los permisos y no se puede modificar.");
  const data = roleSchema.parse(input);
  const hidden = role.permissions.filter((p) => isPermission(p) && !VISIBLE_PERMISSIONS.has(p));
  const permissions = [...new Set([...data.permissions.filter((p) => VISIBLE_PERMISSIONS.has(p)), ...hidden])];
  await ctx.db.$transaction(async (tx) => {
    await tx.role.update({ where: { id: roleId }, data: { name: data.name, permissions } });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "role.update",
      entity: "Role",
      entityId: roleId,
      before: { name: role.name, permissions: role.permissions },
      after: { name: data.name, permissions },
      ip: ctx.ip,
    });
  });
}
