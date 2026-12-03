import type { AuditAction } from "@/server/audit";

/** Texto legible de cada acción auditada. */
export const AUDIT_LABELS: Record<AuditAction, string> = {
  "member.create": "Alta de socio",
  "member.update": "Edición de socio",
  "member.photo": "Cambio de foto",
  "member.deactivate": "Baja de socio",
  "member.reactivate": "Reactivación de socio",
  "member.invite": "Invitación al portal",
  "member.qr_regenerate": "Nuevo QR",
  "plan.create": "Alta de plan",
  "plan.update": "Edición de plan",
  "membership.create": "Asignación de membresía",
  "membership.cancel": "Cancelación de membresía",
  "membership.freeze": "Congelamiento",
  "membership.update": "Edición de membresía",
  "charge.create": "Cargo",
  "charge.void": "Anulación de cargo",
  "payment.create": "Cobro",
  "payment.void": "Anulación de pago",
  "access.correct": "Corrección de acceso",
  "access.override": "Ingreso autorizado manualmente",
  "cash.open": "Apertura de caja",
  "cash.close": "Cierre de caja",
  "cash.movement": "Movimiento de caja",
  "expense.create": "Gasto",
  "expense.void": "Anulación de gasto",
  "routine.create": "Rutina nueva",
  "routine.update": "Edición de rutina",
  "routine.archive": "Rutina archivada",
  "role.create": "Alta de rol",
  "role.update": "Edición de rol",
  "employee.create": "Alta de empleado",
  "employee.update": "Edición de empleado",
  "employee.activate": "Reactivación de empleado",
  "employee.deactivate": "Baja de empleado",
  "employee.invite": "Acceso al panel",
  "settings.update": "Configuración",
  "modules.update": "Módulos",
  "payment_method.update": "Medio de pago",
  "expense_category.update": "Categoría de gasto",
  "tenant.create": "Alta de gimnasio",
  "tenant.update": "Edición de gimnasio",
  "tenant.suspend": "Suspensión de gimnasio",
  "tenant.activate": "Reactivación de gimnasio",
};

/** Ruta del panel donde ver la entidad afectada (si existe). */
export function auditEntityHref(entity: string, id: string | null): string | null {
  if (!id) return null;
  switch (entity) {
    case "Member":
      return `/admin/socios/${id}`;
    case "Payment":
      return `/admin/pagos/${id}/recibo`;
    case "Routine":
      return `/admin/rutinas/${id}`;
    case "Employee":
      return `/admin/personal/${id}`;
    case "CashSession":
      return `/admin/caja/${id}`;
    default:
      return null;
  }
}
