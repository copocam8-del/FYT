import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import { rawDb } from "@/server/db/raw";
import { loadStaffContext } from "@/server/context";
import { createTenantFromPlatform, setTenantStatus } from "@/server/modules/platform/tenants";

let adminId: string;

beforeAll(async () => {
  await resetDatabase();
  adminId = (await rawDb.user.create({ data: { email: "root@plataforma.test", name: "Root", isPlatformAdmin: true } })).id;
});

describe("administración central", () => {
  it("crea un gimnasio con invitación al dueño y solo módulos disponibles", async () => {
    const res = await createTenantFromPlatform(adminId, {
      name: "Nuevo Gym",
      slug: "nuevo-gym",
      ownerFirstName: "Ana",
      ownerLastName: "Dueña",
      ownerEmail: "ana@nuevo.test",
      modules: ["TRIALS", "INVENTORY"],
    });
    expect(res.link).toMatch(/\/activar\//);
    const t = await rawDb.tenant.findUniqueOrThrow({ where: { id: res.tenant.id } });
    expect(t.enabledModules).toEqual(["TRIALS"]);
    expect(await rawDb.role.count({ where: { tenantId: t.id } })).toBeGreaterThan(3);
  });

  it("rechaza identificadores repetidos", async () => {
    await expect(
      createTenantFromPlatform(adminId, { name: "Otro", slug: "nuevo-gym", ownerFirstName: "B", ownerLastName: "C", ownerEmail: "b@c.test" }),
    ).rejects.toThrow(/en uso/);
  });

  it("suspender corta el acceso y reactivar lo devuelve", async () => {
    const { tenant, owner, ctx } = await createGym("Suspendible");
    expect(ctx).toBeTruthy();
    await setTenantStatus(adminId, tenant.id, "SUSPENDED");
    expect(await loadStaffContext(owner.id, tenant.id)).toBeNull();
    await setTenantStatus(adminId, tenant.id, "ACTIVE");
    expect(await loadStaffContext(owner.id, tenant.id)).not.toBeNull();
    expect(await rawDb.auditLog.count({ where: { tenantId: tenant.id, action: { in: ["tenant.suspend", "tenant.activate"] } } })).toBe(2);
  });
});
