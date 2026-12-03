import type { Prisma } from "@/generated/prisma/client";
import type { TenantDb, TenantTx } from "./db/tenant";

/**
 * Acciones auditadas (sección 27). Se registran con valor anterior y nuevo cuando corresponde.
 */
export type AuditAction =
  | "member.create"
  | "member.update"
  | "member.photo"
  | "member.deactivate"
  | "member.reactivate"
  | "member.invite"
  | "member.qr_regenerate"
  | "plan.create"
  | "plan.update"
  | "membership.create"
  | "membership.cancel"
  | "membership.freeze"
  | "membership.update"
  | "charge.create"
  | "charge.void"
  | "payment.create"
  | "payment.void"
  | "access.correct"
  | "cash.open"
  | "cash.close"
  | "cash.movement"
  | "expense.create"
  | "expense.void"
  | "routine.create"
  | "routine.update"
  | "routine.archive"
  | "role.create"
  | "role.update"
  | "employee.create"
  | "employee.update"
  | "employee.activate"
  | "employee.deactivate"
  | "employee.invite"
  | "access.override"
  | "tenant.create"
  | "tenant.update"
  | "tenant.suspend"
  | "tenant.activate"
  | "payment_method.update"
  | "expense_category.update"
  | "settings.update"
  | "modules.update";

type AuditInput = {
  userId: string | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

/** Convierte valores (Decimal, Date) a JSON plano para guardarlos en la auditoría. */
function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

/**
 * Registra una operación en la auditoría del gimnasio.
 * Pasá el cliente transaccional (`tx`) cuando la operación es parte de una transacción.
 */
export async function audit(db: TenantDb | TenantTx, tenantId: string, input: AuditInput) {
  await db.auditLog.create({
    data: {
      tenantId,
      userId: input.userId,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      before: toJson(input.before),
      after: toJson(input.after),
      ip: input.ip ?? null,
    },
  });
}

/** Devuelve solo los campos que cambiaron entre dos objetos (para auditar actualizaciones). */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    const prev = before[key];
    const next = after[key];
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      b[key] = prev;
      a[key] = next;
    }
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 };
}
