import type { ModuleKey } from "@/generated/prisma/enums";

/**
 * Registro de módulos OPCIONALES (sección 28). Cada gimnasio los activa o desactiva en Configuración.
 * Un módulo desactivado no aparece en la navegación y sus rutas responden 404.
 *
 * Las funcionalidades FUTURAS no se registran acá: viven solo en docs/PLAN_FASES.md.
 */
export type OptionalModule = {
  key: ModuleKey;
  name: string;
  description: string;
  /** Si es false, el módulo existe en el modelo pero todavía no tiene pantallas: no se ofrece a los gimnasios. */
  available: boolean;
};

export const OPTIONAL_MODULES: readonly OptionalModule[] = [
  {
    key: "MEMBERSHIP_FREEZE",
    name: "Congelamiento de membresías",
    description: "Permite pausar una membresía y extender su vencimiento.",
    available: true,
  },
  {
    key: "EXIT_TRACKING",
    name: "Seguimiento de salidas",
    description: "Registra también la salida: personas dentro, permanencia y horarios pico.",
    available: true,
  },
  {
    key: "CAPACITY",
    name: "Capacidad máxima",
    description: "Muestra la ocupación actual respecto de la capacidad del gimnasio (requiere seguimiento de salidas).",
    available: true,
  },
  {
    key: "TRIALS",
    name: "Períodos de prueba",
    description: "Pases de prueba gratuitos o de un día.",
    available: true,
  },
  { key: "INVENTORY", name: "Inventario y ventas", description: "Productos, stock y ventas internas.", available: false },
  { key: "SUPPLIERS", name: "Proveedores y compras", description: "Proveedores, compras y cuentas por pagar.", available: false },
  { key: "SURVEYS", name: "Encuestas", description: "Encuestas internas en el portal del socio.", available: false },
  { key: "BODY_PROGRESS", name: "Evolución física", description: "Medidas y progreso físico de los socios.", available: false },
  { key: "CRM", name: "Socios potenciales", description: "Seguimiento de consultas y recordatorios.", available: false },
  { key: "GUESTS", name: "Invitados", description: "Registro de invitados de los socios.", available: false },
  { key: "EQUIPMENT", name: "Equipamiento", description: "Máquinas, mantenimiento y reparaciones.", available: false },
  { key: "HR", name: "Recursos humanos", description: "Legajos, ausencias, vacaciones y pagos al personal.", available: false },
  { key: "DOCUMENTS", name: "Documentación de socios", description: "Fichas, reglamentos, certificados y vencimientos.", available: false },
  { key: "INCIDENTS", name: "Incidentes", description: "Registro de accidentes, objetos perdidos y conflictos.", available: false },
];

/** Módulos que se pueden ofrecer hoy a los gimnasios (los no disponibles no se muestran). */
export const AVAILABLE_MODULES = OPTIONAL_MODULES.filter((m) => m.available);

export function moduleInfo(key: ModuleKey): OptionalModule | undefined {
  return OPTIONAL_MODULES.find((m) => m.key === key);
}
