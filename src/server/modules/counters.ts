import type { TenantDb, TenantTx } from "@/server/db/tenant";

/**
 * Siguiente número correlativo del gimnasio para una clave (socio, recibo...).
 * Usa un UPSERT con incremento atómico: es seguro con operaciones concurrentes.
 */
export async function nextCounter(db: TenantDb | TenantTx, tenantId: string, key: "member" | "receipt"): Promise<number> {
  const row = await db.tenantCounter.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return row.value;
}
