import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runAllTenantsJobs } from "@/server/jobs";

/** Tareas diarias de todos los gimnasios. Protegido con CRON_SECRET (si no está configurado, queda deshabilitado). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new NextResponse("No autorizado", { status: 401 });
  }
  const results = await runAllTenantsJobs();
  return NextResponse.json({ ok: true, tenants: Object.keys(results).length, results });
}
