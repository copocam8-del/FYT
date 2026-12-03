import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import { tenantDb, TenantViolationError } from "@/server/db/tenant";
import { rawDb } from "@/server/db/raw";
import type { ServiceContext } from "@/server/context";

let gymA: ServiceContext;
let gymB: ServiceContext;
let memberA: { id: string };
let memberB: { id: string };

async function addMember(ctx: ServiceContext, dni: string, number: number) {
  return ctx.db.member.create({
    data: { tenantId: ctx.tenantId, number, firstName: "Socio", lastName: dni, dni, qrToken: `qr-${dni}` },
  });
}

beforeAll(async () => {
  await resetDatabase();
  gymA = (await createGym("Gym A")).ctx;
  gymB = (await createGym("Gym B")).ctx;
  memberA = await addMember(gymA, "111", 1);
  memberB = await addMember(gymB, "222", 1);
});

describe("aislamiento multitenant — capa 2: cliente con alcance de tenant", () => {
  it("las lecturas solo devuelven datos del propio gimnasio", async () => {
    const a = await gymA.db.member.findMany();
    expect(a.map((m) => m.id)).toEqual([memberA.id]);
    expect(await gymB.db.member.count()).toBe(1);
  });

  it("findUnique por id de otro gimnasio devuelve null", async () => {
    expect(await gymA.db.member.findUnique({ where: { id: memberB.id } })).toBeNull();
  });

  it("filtrar explícitamente por otro tenantId se rechaza", async () => {
    await expect(gymA.db.member.findMany({ where: { tenantId: gymB.tenantId } })).rejects.toThrow(TenantViolationError);
  });

  it("no se puede crear un registro en otro gimnasio", async () => {
    await expect(
      gymA.db.member.create({
        data: { tenantId: gymB.tenantId, number: 99, firstName: "X", lastName: "Y", dni: "999", qrToken: "qr-999" },
      }),
    ).rejects.toThrow(TenantViolationError);
  });

  it("update/delete sobre registros de otro gimnasio no los afecta", async () => {
    await expect(gymA.db.member.update({ where: { id: memberB.id }, data: { notes: "hackeado" } })).rejects.toThrow();
    const res = await gymA.db.member.updateMany({ where: { id: memberB.id }, data: { notes: "hackeado" } });
    expect(res.count).toBe(0);
    const del = await gymA.db.member.deleteMany({ where: {} });
    expect(del.count).toBe(1); // borra solo el propio
    const stillThere = await rawDb.member.findUnique({ where: { id: memberB.id } });
    expect(stillThere?.notes).toBeNull();
    memberA = await addMember(gymA, "111", 1);
  });

  it("no permite cambiar el tenantId en una actualización", async () => {
    await expect(
      gymA.db.member.update({ where: { id: memberA.id }, data: { tenantId: gymB.tenantId } }),
    ).rejects.toThrow(TenantViolationError);
  });

  it("rechaza escrituras anidadas que podrían saltear el filtro", async () => {
    await expect(
      gymA.db.member.update({
        where: { id: memberA.id },
        data: { notifications: { create: { tenantId: gymB.tenantId, kind: "x", title: "x", body: "x" } } } as never,
      }),
    ).rejects.toThrow(TenantViolationError);
  });

  it("agregaciones y conteos respetan el gimnasio", async () => {
    const agg = await gymA.db.member.aggregate({ _count: true });
    expect(agg._count).toBe(1);
  });

  it("no da acceso a modelos globales (usuarios, sesiones)", async () => {
    const db = tenantDb(gymA.tenantId) as unknown as { user: { findMany: () => Promise<unknown> } };
    await expect(db.user.findMany()).rejects.toThrow(TenantViolationError);
  });

  it("solo puede leer su propio Tenant", async () => {
    await expect(gymA.db.tenant.findUnique({ where: { id: gymB.tenantId } })).rejects.toThrow(TenantViolationError);
    const own = await gymA.db.tenant.findFirst({});
    expect(own?.id).toBe(gymA.tenantId);
  });

  it("las transacciones interactivas mantienen el filtro", async () => {
    const ids = await gymA.db.$transaction(async (tx) => (await tx.member.findMany()).map((m) => m.id));
    expect(ids).toEqual([memberA.id]);
  });
});

describe("aislamiento multitenant — capa 3: claves foráneas compuestas en PostgreSQL", () => {
  it("la base rechaza un cargo de un gimnasio que apunta a un socio de otro", async () => {
    await expect(
      rawDb.charge.create({
        data: {
          tenantId: gymA.tenantId,
          memberId: memberB.id, // socio del gimnasio B
          type: "OTHER",
          description: "cruce",
          amount: 100,
          dueDate: new Date(),
        },
      }),
    ).rejects.toThrow();
  });

  it("la base rechaza un pago con medio de pago de otro gimnasio", async () => {
    const methodB = await gymB.db.paymentMethod.findFirstOrThrow();
    await expect(
      rawDb.payment.create({
        data: { tenantId: gymA.tenantId, memberId: memberA.id, amount: 10, methodId: methodB.id, receiptNumber: 1 },
      }),
    ).rejects.toThrow();
  });
});
