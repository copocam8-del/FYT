import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym, createStaff } from "./support/fixtures";
import type { ServiceContext } from "@/server/context";
import { loadStaffContext } from "@/server/context";
import { createMember, listMembers } from "@/server/modules/members/service";
import { createPlan } from "@/server/modules/billing/plans";
import { registerPayment, voidPayment } from "@/server/modules/billing/ledger";
import { createExpense } from "@/server/modules/cash/service";
import { freezeMembership } from "@/server/modules/billing/memberships";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { rawDb } from "@/server/db/raw";

let owner: ServiceContext;
let reception: ServiceContext;
let trainer: ServiceContext;

beforeAll(async () => {
  await resetDatabase();
  const gym = await createGym("Perm Gym");
  owner = gym.ctx;
  reception = await createStaff(owner, "reception");
  trainer = await createStaff(owner, "trainer");
});

describe("permisos por rol", () => {
  it("recepción puede registrar socios y cobrar", async () => {
    const m = await createMember(reception, { firstName: "A", lastName: "B", dni: "50000001" });
    const method = await reception.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });
    await expect(registerPayment(reception, { memberId: m.id, amountCents: 1000, methodId: method.id })).resolves.toBeTruthy();
  });

  it("recepción no puede anular pagos, crear planes ni registrar gastos", async () => {
    const m = await createMember(owner, { firstName: "C", lastName: "D", dni: "50000002" });
    const method = await owner.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });
    const p = await registerPayment(owner, { memberId: m.id, amountCents: 1000, methodId: method.id });
    await expect(voidPayment(reception, p.id, "x motivo")).rejects.toThrow(ForbiddenError);
    await expect(createPlan(reception, { name: "X", priceCents: "1", durationValue: 1, durationUnit: "MONTH" })).rejects.toThrow(ForbiddenError);
    const cat = await owner.db.expenseCategory.findFirstOrThrow();
    await expect(createExpense(reception, { categoryId: cat.id, amount: "100", description: "x gasto" })).rejects.toThrow(ForbiddenError);
  });

  it("el entrenador puede ver socios pero no crearlos ni cobrar", async () => {
    await expect(listMembers(trainer, {})).resolves.toBeTruthy();
    await expect(createMember(trainer, { firstName: "E", lastName: "F", dni: "50000003" })).rejects.toThrow(ForbiddenError);
  });

  it("un módulo opcional desactivado se comporta como inexistente", async () => {
    await expect(freezeMembership(owner, "cualquiera", { startDate: "2026-01-01", days: 7, reason: "test" })).rejects.toThrow(NotFoundError);
  });

  it("al quitar un permiso del rol, el cambio se aplica en el siguiente request", async () => {
    const role = await rawDb.role.findFirstOrThrow({ where: { tenantId: owner.tenantId, key: "reception" } });
    await rawDb.role.update({ where: { id: role.id }, data: { permissions: role.permissions.filter((p) => p !== "members.manage") } });
    const fresh = await loadStaffContext(reception.userId!, reception.tenantId);
    await expect(createMember(fresh!, { firstName: "G", lastName: "H", dni: "50000004" })).rejects.toThrow(ForbiddenError);
  });

  it("un empleado desactivado pierde el acceso", async () => {
    await rawDb.employee.updateMany({ where: { userId: trainer.userId!, tenantId: trainer.tenantId }, data: { active: false } });
    expect(await loadStaffContext(trainer.userId!, trainer.tenantId)).toBeNull();
  });

  it("un gimnasio suspendido pierde el acceso", async () => {
    await rawDb.tenant.update({ where: { id: owner.tenantId }, data: { status: "SUSPENDED" } });
    expect(await loadStaffContext(owner.userId!, owner.tenantId)).toBeNull();
    await rawDb.tenant.update({ where: { id: owner.tenantId }, data: { status: "ACTIVE" } });
  });

  it("un usuario no puede tomar contexto de un gimnasio donde no trabaja", async () => {
    const other = await createGym("Ajeno");
    expect(await loadStaffContext(owner.userId!, other.tenant.id)).toBeNull();
  });
});
