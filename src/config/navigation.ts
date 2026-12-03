import type { ModuleKey } from "@/generated/prisma/enums";
import type { Permission } from "@/server/auth/permissions";

/**
 * Navegación del panel administrativo. Cada ítem se muestra solo si el usuario tiene ALGUNO de los permisos
 * indicados y, si corresponde, el módulo opcional está activo.
 */
export type NavItem = {
  href: string;
  label: string;
  icon: string;
  anyOf?: Permission[];
  module?: ModuleKey;
  group: "operacion" | "gestion" | "config";
};

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Inicio", icon: "home", group: "operacion" },
  { href: "/admin/acceso", label: "Recepción", icon: "scan", anyOf: ["access.checkin"], group: "operacion" },
  { href: "/admin/socios", label: "Socios", icon: "users", anyOf: ["members.view"], group: "operacion" },
  { href: "/admin/pagos", label: "Cobros", icon: "receipt", anyOf: ["payments.view"], group: "operacion" },
  { href: "/admin/caja", label: "Caja", icon: "wallet", anyOf: ["cash.operate", "cash.view"], group: "operacion" },
  { href: "/admin/rutinas", label: "Rutinas", icon: "dumbbell", anyOf: ["routines.manage"], group: "operacion" },
  { href: "/admin/gastos", label: "Gastos", icon: "trending-down", anyOf: ["expenses.manage", "finance.view"], group: "gestion" },
  { href: "/admin/planes", label: "Planes", icon: "tags", anyOf: ["plans.manage"], group: "gestion" },
  { href: "/admin/asistencias", label: "Asistencias", icon: "calendar-check", anyOf: ["reports.view", "finance.view"], group: "gestion" },
  { href: "/admin/personal", label: "Personal", icon: "id-card", anyOf: ["staff.manage"], group: "config" },
  { href: "/admin/configuracion", label: "Configuración", icon: "settings", anyOf: ["settings.manage"], group: "config" },
  { href: "/admin/auditoria", label: "Auditoría", icon: "shield", anyOf: ["audit.view"], group: "config" },
];

export function visibleNav(permissions: ReadonlySet<Permission>, modules: ReadonlySet<ModuleKey>): NavItem[] {
  return ADMIN_NAV.filter(
    (item) => (!item.anyOf || item.anyOf.some((p) => permissions.has(p))) && (!item.module || modules.has(item.module)),
  );
}
