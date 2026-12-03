import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import type { ServiceContext } from "@/server/context";
import { createMember } from "@/server/modules/members/service";
import { createPlan, computeEndDate } from "@/server/modules/billing/plans";
import { assignMembership, cancelMembership, freezeMembership } from "@/server/modules/billing/memberships";
import {
  applyLateFee,
  createManualCharge,
  getAccountSummary,
  registerPayment,
  voidCharge,
  voidPayment,
} from "@/server/modules/billing/ledger";
import { closeCash, openCash, computeSessionTotals, createExpense, addCashMovement } from "@/server/modules/cash/service";
import { addDays, parseCalendarDate, todayInTz, toInputDate } from "@/lib/dates";
import { toCents } from "@/lib/money";
import { rawDb } from "@/server/db/raw";

let ctx: ServiceContext;
let cashMethodId: string;
let transferMethodId: string;
let planId: string;

async function newMember(dni: string) {
  return createMember(ctx, { firstName: "Ana", lastName: `Pérez ${dni}`, dni });
}

async function summary(memberId: string) {
  return getAccountSummary(ctx.db, memberId, todayInTz(ctx.settings.timezone));
}

beforeAll(async () => {
  await resetDatabase();
  ctx = (await createGym("Billing Gym", ["MEMBERSHIP_FREEZE", "TRIALS"])).ctx;
  cashMethodId = (await ctx.db.paymentMethod.findFirstOrThrow({ where: { isCash: true } })).id;
  transferMethodId = (await ctx.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } })).id;
  planId = (
    await createPlan(ctx, { name: "Mensual", priceCents: "35.000", durationValue: 1, durationUnit: "MONTH", graceDays: 0, lateFeeCents: "3.500" })
  ).id;
});

beforeEach(async () => {
  // Cada test empieza sin caja abierta.
  await rawDb.cashSession.updateMany({ where: { tenantId: ctx.tenantId, status: "OPEN" }, data: { status: "CLOSED" } });
});

describe("planes y membresías", () => {
  it("calcula vencimientos inclusivos", () => {
    const start = parseCalendarDate("2026-01-15")!;
    expect(toInputDate(computeEndDate(start, 1, "MONTH"))).toBe("2026-02-14");
    expect(toInputDate(computeEndDate(start, 2, "WEEK"))).toBe("2026-01-28");
    expect(toInputDate(computeEndDate(start, 1, "DAY"))).toBe("2026-01-15");
  });

  it("asignar un plan genera la membresía y el cargo con el precio del momento", async () => {
    const m = await newMember("30000001");
    const { membership } = await assignMembership(ctx, { memberId: m.id, planId });
    expect(toCents(membership.price)).toBe(3_500_000);
    const s = await summary(m.id);
    expect(s.balanceCents).toBe(3_500_000);
    // Con tolerancia 0, la cuota vence hoy: todavía no es deuda "vencida".
    expect(s.overdueCents).toBe(0);
  });

  it("no permite membresías superpuestas y sugiere la renovación al día siguiente", async () => {
    const m = await newMember("30000002");
    const { membership } = await assignMembership(ctx, { memberId: m.id, planId });
    await expect(assignMembership(ctx, { memberId: m.id, planId, startDate: toInputDate(membership.startDate) })).rejects.toThrow(/superpone/);
    const { membership: renewal } = await assignMembership(ctx, { memberId: m.id, planId });
    expect(toInputDate(renewal.startDate)).toBe(toInputDate(addDays(membership.endDate, 1)));
  });

  it("cambiar el precio del plan no altera membresías ya asignadas", async () => {
    const m = await newMember("30000003");
    const { membership } = await assignMembership(ctx, { memberId: m.id, planId });
    await rawDb.plan.update({ where: { id: planId }, data: { price: "40000" } });
    const again = await ctx.db.membership.findUniqueOrThrow({ where: { id: membership.id } });
    expect(toCents(again.price)).toBe(3_500_000);
    await rawDb.plan.update({ where: { id: planId }, data: { price: "35000" } });
  });

  it("cancelar con anulación de cuota deja el saldo en cero", async () => {
    const m = await newMember("30000004");
    const { membership } = await assignMembership(ctx, { memberId: m.id, planId });
    await cancelMembership(ctx, membership.id, "Se mudó", true);
    expect((await summary(m.id)).balanceCents).toBe(0);
  });

  it("congelar extiende el vencimiento y respeta los límites", async () => {
    const m = await newMember("30000005");
    const { membership } = await assignMembership(ctx, { memberId: m.id, planId });
    await expect(freezeMembership(ctx, membership.id, { startDate: toInputDate(membership.startDate), days: 3, reason: "Viaje" })).rejects.toThrow(/mínimo/);
    await freezeMembership(ctx, membership.id, { startDate: toInputDate(membership.startDate), days: 10, reason: "Viaje" });
    const updated = await ctx.db.membership.findUniqueOrThrow({ where: { id: membership.id } });
    expect(toInputDate(updated.endDate)).toBe(toInputDate(addDays(membership.endDate, 10)));
    await expect(freezeMembership(ctx, membership.id, { startDate: toInputDate(membership.startDate), days: 25, reason: "Otro" })).rejects.toThrow(/máximo anual/);
  });
});

describe("pagos y cuenta corriente", () => {
  it("ejemplo de la definición: cuota 35.000 + producto 10.000 = deuda 45.000, pagos parciales", async () => {
    const m = await newMember("30000010");
    await assignMembership(ctx, { memberId: m.id, planId });
    await createManualCharge(ctx, { memberId: m.id, description: "Proteína", amountCents: 1_000_000 });
    expect((await summary(m.id)).balanceCents).toBe(4_500_000);

    await registerPayment(ctx, { memberId: m.id, amountCents: 2_000_000, methodId: transferMethodId });
    let s = await summary(m.id);
    expect(s.balanceCents).toBe(2_500_000);
    // FIFO: la cuota (más antigua) queda parcialmente paga, el producto pendiente.
    const charges = await ctx.db.charge.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "asc" } });
    expect(charges.map((c) => c.status)).toEqual(["PARTIAL", "PENDING"]);
    expect(toCents(charges[0].paidAmount)).toBe(2_000_000);

    await registerPayment(ctx, { memberId: m.id, amountCents: 2_500_000, methodId: transferMethodId });
    s = await summary(m.id);
    expect(s.balanceCents).toBe(0);
    const after = await ctx.db.charge.findMany({ where: { memberId: m.id } });
    expect(after.every((c) => c.status === "PAID")).toBe(true);
  });

  it("un pago de más queda como saldo a favor y se aplica al próximo cargo", async () => {
    const m = await newMember("30000011");
    await registerPayment(ctx, { memberId: m.id, amountCents: 5_000_000, methodId: transferMethodId });
    expect((await summary(m.id)).balanceCents).toBe(-5_000_000);
    await assignMembership(ctx, { memberId: m.id, planId });
    const s = await summary(m.id);
    expect(s.balanceCents).toBe(-1_500_000);
    const charge = await ctx.db.charge.findFirstOrThrow({ where: { memberId: m.id } });
    expect(charge.status).toBe("PAID");
  });

  it("anular un pago vuelve a dejar la deuda y conserva el pago como ANULADO", async () => {
    const m = await newMember("30000012");
    await assignMembership(ctx, { memberId: m.id, planId });
    const p = await registerPayment(ctx, { memberId: m.id, amountCents: 3_500_000, methodId: transferMethodId });
    expect((await summary(m.id)).balanceCents).toBe(0);
    await voidPayment(ctx, p.id, "Error de carga");
    expect((await summary(m.id)).balanceCents).toBe(3_500_000);
    const voided = await ctx.db.payment.findUniqueOrThrow({ where: { id: p.id } });
    expect(voided.status).toBe("VOIDED");
    expect(await ctx.db.paymentAllocation.count({ where: { paymentId: p.id } })).toBe(0);
  });

  it("anular un cargo pagado libera el dinero como saldo a favor", async () => {
    const m = await newMember("30000013");
    const c = await createManualCharge(ctx, { memberId: m.id, description: "Remera", amountCents: 1_000_000 });
    await registerPayment(ctx, { memberId: m.id, amountCents: 1_000_000, methodId: transferMethodId });
    await voidCharge(ctx, c.id, "Devolución");
    expect((await summary(m.id)).balanceCents).toBe(-1_000_000);
  });

  it("los recibos son correlativos por gimnasio", async () => {
    const m = await newMember("30000014");
    const a = await registerPayment(ctx, { memberId: m.id, amountCents: 100, methodId: transferMethodId });
    const b = await registerPayment(ctx, { memberId: m.id, amountCents: 100, methodId: transferMethodId });
    expect(b.receiptNumber).toBe(a.receiptNumber + 1);
  });

  it("pagos simultáneos del mismo socio no duplican imputaciones", async () => {
    const m = await newMember("30000015");
    await assignMembership(ctx, { memberId: m.id, planId });
    await Promise.all([
      registerPayment(ctx, { memberId: m.id, amountCents: 2_000_000, methodId: transferMethodId }),
      registerPayment(ctx, { memberId: m.id, amountCents: 2_000_000, methodId: transferMethodId }),
    ]);
    const charge = await ctx.db.charge.findFirstOrThrow({ where: { memberId: m.id } });
    expect(toCents(charge.paidAmount)).toBe(3_500_000);
    expect((await summary(m.id)).balanceCents).toBe(-500_000);
  });

  it("deuda vencida y recargo manual por mora", async () => {
    const m = await newMember("30000016");
    const today = todayInTz(ctx.settings.timezone);
    await assignMembership(ctx, { memberId: m.id, planId, startDate: toInputDate(addDays(today, -10)) });
    const s = await summary(m.id);
    expect(s.overdueCents).toBe(3_500_000);
    const charge = await ctx.db.charge.findFirstOrThrow({ where: { memberId: m.id } });
    await applyLateFee(ctx, charge.id);
    expect((await summary(m.id)).balanceCents).toBe(3_850_000);
    await expect(applyLateFee(ctx, charge.id)).rejects.toThrow(/Ya se aplicó/);
  });

  it("cobrar en efectivo exige caja abierta", async () => {
    const m = await newMember("30000017");
    await expect(registerPayment(ctx, { memberId: m.id, amountCents: 1000, methodId: cashMethodId })).rejects.toThrow(/caja abierta/);
  });

  it("asignar y cobrar en una sola operación", async () => {
    await openCash(ctx, { openingAmount: "0" });
    const m = await newMember("30000018");
    const { payment } = await assignMembership(ctx, { memberId: m.id, planId, payAmount: "35.000", payMethodId: cashMethodId });
    expect(payment).not.toBeNull();
    expect((await summary(m.id)).balanceCents).toBe(0);
    await closeCash(ctx, { countedAmount: "35000" });
  });
});

describe("caja", () => {
  it("calcula el efectivo esperado y la diferencia al cerrar", async () => {
    await openCash(ctx, { openingAmount: "10.000" });
    await expect(openCash(ctx, { openingAmount: "0" })).rejects.toThrow(/Ya hay una caja abierta/);
    const m = await newMember("30000020");
    await registerPayment(ctx, { memberId: m.id, amountCents: 2_000_000, methodId: cashMethodId });
    await registerPayment(ctx, { memberId: m.id, amountCents: 5_000_000, methodId: transferMethodId }); // no suma efectivo
    const cat = await ctx.db.expenseCategory.findFirstOrThrow({ where: { name: "Mantenimiento" } });
    await createExpense(ctx, { categoryId: cat.id, amount: "3.000", description: "Lamparitas", paidFromCash: true });
    await addCashMovement(ctx, { type: "WITHDRAWAL", amount: "5.000", concept: "Retiro del dueño" });

    const open = await ctx.db.cashSession.findFirstOrThrow({ where: { status: "OPEN" } });
    const totals = await computeSessionTotals(ctx.db, open.id);
    // 10.000 + 20.000 − 3.000 − 5.000 = 22.000
    expect(totals.expectedCashCents).toBe(2_200_000);

    const { differenceCents } = await closeCash(ctx, { countedAmount: "21.500" });
    expect(differenceCents).toBe(-50_000);
  });

  it("anular un pago en efectivo con la caja abierta lo saca del esperado", async () => {
    const session = await openCash(ctx, { openingAmount: "0" });
    const m = await newMember("30000021");
    const p = await registerPayment(ctx, { memberId: m.id, amountCents: 1_000_000, methodId: cashMethodId });
    await voidPayment(ctx, p.id, "Cobrado por error");
    const totals = await computeSessionTotals(ctx.db, session.id);
    expect(totals.expectedCashCents).toBe(0);
  });
});
