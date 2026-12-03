import { Prisma } from "@/generated/prisma/client";
import { rawDb } from "./raw";

/**
 * Modelos que pertenecen a un gimnasio (tienen columna `tenantId`).
 * El test `tests/tenant-models.test.ts` verifica que esta lista coincida con el esquema.
 */
export const TENANT_MODELS = new Set<string>([
  "TenantSettings",
  "TenantCounter",
  "Role",
  "Employee",
  "StoredFile",
  "Member",
  "MemberPhoto",
  "MemberStatusChange",
  "Plan",
  "Membership",
  "MembershipFreeze",
  "Charge",
  "PaymentMethod",
  "Payment",
  "PaymentAllocation",
  "AccessLog",
  "CashSession",
  "CashMovement",
  "ExpenseCategory",
  "Expense",
  "Exercise",
  "Routine",
  "RoutineDay",
  "RoutineItem",
  "Notification",
  "AuditLog",
]);

/** Modelos globales que el código de un gimnasio jamás debe tocar directamente. */
const FORBIDDEN_MODELS = new Set<string>(["User", "Session", "AuthToken", "LoginAttempt", "WebAuthnCredential"]);

/** Campos JSON libres: no se inspeccionan en busca de escrituras anidadas. */
const JSON_FIELDS = new Set<string>(["AuditLog.before", "AuditLog.after"]);

const NESTED_WRITE_KEYS = [
  "create",
  "createMany",
  "connect",
  "connectOrCreate",
  "upsert",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
  "disconnect",
];

export class TenantViolationError extends Error {
  constructor(message: string) {
    super(`[aislamiento de tenant] ${message}`);
    this.name = "TenantViolationError";
  }
}

type Args = Record<string, unknown>;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function assertNoNestedWrites(model: string, data: unknown) {
  if (!isPlainObject(data)) return;
  for (const [field, value] of Object.entries(data)) {
    if (JSON_FIELDS.has(`${model}.${field}`)) continue;
    if (isPlainObject(value) && NESTED_WRITE_KEYS.some((k) => k in value)) {
      throw new TenantViolationError(
        `${model}.${field}: no se permiten escrituras anidadas en el cliente de tenant; usá claves foráneas (xxxId).`,
      );
    }
  }
}

function checkTenantField(model: string, obj: Record<string, unknown>, tenantId: string) {
  if ("tenantId" in obj && obj.tenantId !== undefined && obj.tenantId !== tenantId) {
    throw new TenantViolationError(`${model}: se intentó usar otro tenantId.`);
  }
  // Claves únicas compuestas que incluyen tenantId, p. ej. { tenantId_dni: { tenantId, dni } }
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith("tenantId_") && isPlainObject(value) && value.tenantId !== tenantId) {
      throw new TenantViolationError(`${model}: clave compuesta ${key} con otro tenantId.`);
    }
  }
}

function scopeWhere(model: string, where: unknown, tenantId: string): Args {
  if (where !== undefined && !isPlainObject(where)) throw new TenantViolationError(`${model}: where inválido.`);
  const w = (where ?? {}) as Args;
  checkTenantField(model, w, tenantId);
  return { AND: [w, { tenantId }] };
}

function scopeUniqueWhere(model: string, where: unknown, tenantId: string): Args {
  if (!isPlainObject(where)) throw new TenantViolationError(`${model}: where único inválido.`);
  checkTenantField(model, where, tenantId);
  return { ...where, tenantId };
}

function scopeCreateData(model: string, data: unknown, tenantId: string): Args {
  if (!isPlainObject(data)) throw new TenantViolationError(`${model}: data inválida.`);
  checkTenantField(model, data, tenantId);
  assertNoNestedWrites(model, data);
  return { ...data, tenantId };
}

function scopeUpdateData(model: string, data: unknown, tenantId: string): Args {
  if (!isPlainObject(data)) throw new TenantViolationError(`${model}: data inválida.`);
  checkTenantField(model, data, tenantId);
  assertNoNestedWrites(model, data);
  // tenantId nunca cambia
  const rest = { ...data };
  delete rest.tenantId;
  return rest;
}

/** Aplica el alcance de tenant a los argumentos de una operación. Exportada para tests. */
export function scopeArgs(model: string, operation: string, args: Args | undefined, tenantId: string): Args {
  const a: Args = { ...(args ?? {}) };
  switch (operation) {
    case "findFirst":
    case "findFirstOrThrow":
    case "findMany":
    case "count":
    case "aggregate":
    case "groupBy":
    case "deleteMany":
      a.where = scopeWhere(model, a.where, tenantId);
      return a;
    case "updateMany":
    case "updateManyAndReturn":
      a.where = scopeWhere(model, a.where, tenantId);
      a.data = scopeUpdateData(model, a.data, tenantId);
      return a;
    case "findUnique":
    case "findUniqueOrThrow":
    case "delete":
      a.where = scopeUniqueWhere(model, a.where, tenantId);
      return a;
    case "update":
      a.where = scopeUniqueWhere(model, a.where, tenantId);
      a.data = scopeUpdateData(model, a.data, tenantId);
      return a;
    case "upsert":
      a.where = scopeUniqueWhere(model, a.where, tenantId);
      a.create = scopeCreateData(model, a.create, tenantId);
      a.update = scopeUpdateData(model, a.update, tenantId);
      return a;
    case "create":
      a.data = scopeCreateData(model, a.data, tenantId);
      return a;
    case "createMany":
    case "createManyAndReturn": {
      const rows = Array.isArray(a.data) ? a.data : [a.data];
      a.data = rows.map((row) => scopeCreateData(model, row, tenantId));
      return a;
    }
    default:
      throw new TenantViolationError(`${model}: operación no soportada en cliente de tenant: ${operation}`);
  }
}

function buildTenantClient(tenantId: string) {
  return rawDb.$extends(
    Prisma.defineExtension({
      name: "tenant-scope",
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            if (FORBIDDEN_MODELS.has(model)) {
              throw new TenantViolationError(`El modelo global ${model} no es accesible desde el cliente de tenant.`);
            }
            if (model === "Tenant") {
              // Solo se puede leer/actualizar el propio gimnasio.
              if (!["findUnique", "findUniqueOrThrow", "findFirst", "update"].includes(operation)) {
                throw new TenantViolationError(`Operación ${operation} sobre Tenant no permitida.`);
              }
              const a = { ...(args as Args) };
              const where = (a.where ?? {}) as Args;
              if (where.id !== undefined && where.id !== tenantId) {
                throw new TenantViolationError("Se intentó acceder a otro gimnasio.");
              }
              a.where = { ...where, id: tenantId };
              return query(a as typeof args);
            }
            if (!TENANT_MODELS.has(model)) {
              throw new TenantViolationError(`Modelo ${model} sin clasificar (agregalo a TENANT_MODELS).`);
            }
            return query(scopeArgs(model, operation, args as Args, tenantId) as typeof args);
          },
        },
      },
    }),
  );
}

export type TenantDb = ReturnType<typeof buildTenantClient>;
/** Cliente transaccional del cliente de tenant (mismo filtro). */
export type TenantTx = Parameters<Parameters<TenantDb["$transaction"]>[0]>[0];

/**
 * Devuelve un cliente Prisma que SOLO ve y escribe datos del gimnasio indicado.
 * El `tenantId` debe venir siempre de la sesión autenticada, nunca de datos del usuario.
 */
export function tenantDb(tenantId: string): TenantDb {
  if (!tenantId) throw new TenantViolationError("tenantId vacío.");
  return buildTenantClient(tenantId);
}
