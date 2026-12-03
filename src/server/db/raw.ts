import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Cliente Prisma SIN filtro de tenant.
 *
 * ⚠️  Solo debe usarse en: autenticación, administración central de la plataforma, seed y tests.
 * Todo el código de los módulos del gimnasio usa `tenantDb(tenantId)` (ver ./tenant.ts).
 */
function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta la variable de entorno DATABASE_URL");
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

const globalForPrisma = globalThis as unknown as { __fytPrisma?: PrismaClient };

export const rawDb: PrismaClient = globalForPrisma.__fytPrisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.__fytPrisma = rawDb;
