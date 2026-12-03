/**
 * Catálogo de permisos del personal del gimnasio.
 * Los permisos se asignan a roles (tabla Role); el dueño puede editar los roles desde Configuración.
 * Cada operación del servidor declara el permiso que requiere.
 */
export const PERMISSIONS = {
  "members.view": "Ver socios",
  "members.manage": "Crear y editar socios, bajas y reactivaciones",
  "members.photo": "Tomar y cambiar fotos de socios",
  "members.portal": "Invitar socios al portal",
  "access.checkin": "Registrar ingresos y egresos",
  "access.correct": "Corregir registros de acceso",
  "plans.manage": "Administrar planes",
  "memberships.manage": "Asignar, renovar, congelar y cancelar membresías",
  "payments.view": "Ver pagos y cuentas corrientes",
  "payments.collect": "Cobrar y registrar pagos",
  "payments.void": "Anular pagos y cargos",
  "charges.manage": "Crear cargos manuales y recargos",
  "cash.operate": "Abrir, cerrar y operar la caja",
  "cash.view": "Ver historial de cajas",
  "expenses.manage": "Registrar gastos",
  "finance.view": "Ver finanzas, recaudación e informes económicos",
  "reports.view": "Ver informes y exportar",
  "routines.manage": "Crear y asignar rutinas",
  "staff.manage": "Administrar empleados, roles y permisos",
  "settings.manage": "Configurar el gimnasio y sus módulos",
  "audit.view": "Ver la auditoría",
  "communications.send": "Enviar comunicados y mensajes",
  "inventory.manage": "Administrar productos y stock",
  "sales.create": "Registrar ventas",
  "suppliers.manage": "Administrar proveedores y compras",
  "equipment.manage": "Administrar equipamiento y mantenimiento",
  "crm.manage": "Gestionar socios potenciales",
  "guests.manage": "Registrar invitados",
  "incidents.manage": "Registrar y ver incidentes",
  "documents.manage": "Administrar documentación de socios",
  "hr.manage": "Recursos humanos (legajos, ausencias, pagos)",
  "surveys.manage": "Crear encuestas y ver resultados",
  "calendar.manage": "Administrar el calendario",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: string): value is Permission {
  return value in PERMISSIONS;
}

export type RoleTemplate = {
  key: string;
  name: string;
  isOwner?: boolean;
  permissions: readonly Permission[];
};

/** Roles iniciales que se crean con cada gimnasio (sección 11 de la definición). */
export const DEFAULT_ROLES: readonly RoleTemplate[] = [
  { key: "owner", name: "Dueño", isOwner: true, permissions: ALL_PERMISSIONS },
  {
    key: "admin",
    name: "Administrador",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "staff.manage" && p !== "audit.view"),
  },
  {
    key: "reception",
    name: "Recepcionista",
    permissions: [
      "members.view",
      "members.manage",
      "members.photo",
      "members.portal",
      "access.checkin",
      "memberships.manage",
      "payments.view",
      "payments.collect",
      "cash.operate",
      "sales.create",
      "guests.manage",
      "crm.manage",
      "incidents.manage",
    ],
  },
  {
    key: "trainer",
    name: "Entrenador",
    permissions: ["members.view", "routines.manage", "access.checkin"],
  },
  {
    key: "staff",
    name: "Personal administrativo",
    permissions: [
      "members.view",
      "members.manage",
      "payments.view",
      "payments.collect",
      "charges.manage",
      "expenses.manage",
      "cash.view",
      "reports.view",
      "documents.manage",
      "calendar.manage",
      "suppliers.manage",
      "inventory.manage",
    ],
  },
];
