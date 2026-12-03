import { rawDb } from "@/server/db/raw";
import { loadSystemContext } from "@/server/context";
import { applyAutomaticLateFees } from "@/server/modules/billing/ledger";

/**
 * TAREAS PERIÓDICAS por gimnasio (hoy: recargo automático por mora, N3).
 *
 * Se ejecutan:
 *  - desde un cron externo: GET /api/cron/diario con `Authorization: Bearer $CRON_SECRET` (producción), o
 *    `npm run jobs` (manual / Programador de tareas de Windows);
 *  - y además, como respaldo, al abrir el panel o el portal (como mucho una vez por hora por gimnasio).
 * NUNCA desde el registro de asistencia.
 */
const MIN_INTERVAL_MS = 60 * 60 * 1000;

export async function runTenantJobs(tenantId: string) {
  const ctx = await loadSystemContext(tenantId);
  if (!ctx) return { lateFees: 0 };
  const lateFees = await applyAutomaticLateFees(ctx);
  return { lateFees };
}

/** Corre las tareas del gimnasio si pasó al menos una hora desde la última vez (reserva el turno de forma atómica). */
export async function maybeRunTenantJobs(tenantId: string) {
  const threshold = new Date(Date.now() - MIN_INTERVAL_MS);
  const claimed = await rawDb.tenantSettings.updateMany({
    where: { tenantId, OR: [{ lastJobsRunAt: null }, { lastJobsRunAt: { lt: threshold } }] },
    data: { lastJobsRunAt: new Date() },
  });
  if (claimed.count === 0) return null;
  try {
    return await runTenantJobs(tenantId);
  } catch (e) {
    console.error("[jobs] Error en tareas del gimnasio", tenantId, e);
    return null;
  }
}

export async function runAllTenantsJobs() {
  const tenants = await rawDb.tenant.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  const results: Record<string, { lateFees: number }> = {};
  for (const t of tenants) {
    results[t.id] = await runTenantJobs(t.id);
    await rawDb.tenantSettings.update({ where: { tenantId: t.id }, data: { lastJobsRunAt: new Date() } });
  }
  return results;
}
