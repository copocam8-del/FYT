import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TENANT_MODELS } from "@/server/db/tenant";

/**
 * Garantiza que todo modelo con columna tenantId esté registrado en TENANT_MODELS
 * (si alguien agrega una tabla y se olvida, este test falla).
 */
describe("registro de modelos de tenant", () => {
  const schema = readFileSync(path.resolve(__dirname, "../prisma/schema.prisma"), "utf8");
  const models = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => ({
    name: m[1],
    hasTenantId: /^\s+tenantId\s+String/m.test(m[2]),
  }));

  it("todo modelo con tenantId está en TENANT_MODELS", () => {
    const missing = models.filter((m) => m.hasTenantId && !TENANT_MODELS.has(m.name)).map((m) => m.name);
    // Session tiene tenantId opcional pero es global (se gestiona solo desde auth).
    expect(missing.filter((m) => m !== "Session")).toEqual([]);
  });

  it("TENANT_MODELS no contiene modelos inexistentes", () => {
    const names = new Set(models.map((m) => m.name));
    expect([...TENANT_MODELS].filter((m) => !names.has(m))).toEqual([]);
  });

  it("todo modelo de tenant (salvo configuración) declara @@unique([tenantId, id])", () => {
    const exempt = new Set(["TenantSettings", "TenantCounter", "AuditLog"]);
    const blocks = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)];
    const lacking = blocks
      .filter(([, name, body]) => TENANT_MODELS.has(name) && !exempt.has(name) && !body.includes("@@unique([tenantId, id])"))
      .map(([, name]) => name);
    expect(lacking).toEqual([]);
  });
});
