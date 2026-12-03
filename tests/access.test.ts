import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import type { ServiceContext } from "@/server/context";
import { createMember, deactivateMember } from "@/server/modules/members/service";
import { createPlan } from "@/server/modules/billing/plans";
import { assignMembership } from "@/server/modules/billing/memberships";
import { registerPayment, getAccountSummary } from "@/server/modules/billing/ledger";
import { checkIn, findMemberByQr, qrPayload } from "@/server/modules/access/service";
import { computeMemberStatus } from "@/server/modules/members/status";
import { addDays, parseCalendarDate, todayInTz, toInputDate } from "@/lib/dates";
import { rawDb } from "@/server/db/raw";

let ctx: ServiceContext;
let other: ServiceContext;
let planId: string;
let transfer: string;

beforeAll(async () => {
  await resetDatabase();
  ctx = (await createGym("Access Gym", ["EXIT_TRACKING", "CAPACITY"])).ctx;
  other = (await createGym("Otro Gym")).ctx;
  planId = (await createPlan(ctx, { name: "Mensual", priceCents: "30000", durationValue: 1, durationUnit: "MONTH", graceDays: 5 })).id;
  transfer = (await ctx.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } })).id;
});

const settings = { dueSoonDays: 5, debtAccessPolicy: "WARN" as const, expiredAccessPolicy: "DENY" as const };
const d = (s: string) => parseCalendarDate(s)!;

describe("semáforo y reglas de acceso (función pura)", () => {
  const today = d("2026-06-10");
  const m = (start: string, end: string, extra = {}) => ({ id: start, startDate: d(start), endDate: d(end), status: "ACTIVE" as const, ...extra });

  it("verde: al día", () => {
    const s = computeMemberStatus({ memberActive: true, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 0, today, settings });
    expect([s.color, s.access.result]).toEqual(["green", "ALLOWED"]);
  });
  it("amarillo: próximo a vencer", () => {
    const s = computeMemberStatus({ memberActive: true, memberships: [m("2026-05-14", "2026-06-13")], overdueCents: 0, today, settings });
    expect([s.color, s.state, s.daysLeft]).toEqual(["yellow", "DUE_SOON", 3]);
  });
  it("una renovación cargada evita el aviso de vencimiento", () => {
    const s = computeMemberStatus({
      memberActive: true,
      memberships: [m("2026-05-14", "2026-06-13"), m("2026-06-14", "2026-07-13")],
      overdueCents: 0,
      today,
      settings,
    });
    expect(s.color).toBe("green");
  });
  it("amarillo con advertencia: deuda (política WARN)", () => {
    const s = computeMemberStatus({ memberActive: true, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 100, today, settings });
    expect([s.color, s.access.result]).toEqual(["yellow", "WARNED"]);
  });
  it("rojo: deuda con política DENY (del plan)", () => {
    const s = computeMemberStatus({
      memberActive: true,
      memberships: [m("2026-06-01", "2026-06-30", { planDebtPolicy: "DENY" })],
      overdueCents: 100,
      today,
      settings,
    });
    expect([s.color, s.access.result]).toEqual(["red", "DENIED"]);
  });
  it("deuda con política ALLOW: permite pero marca amarillo", () => {
    const s = computeMemberStatus({ memberActive: true, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 100, today, settings: { ...settings, debtAccessPolicy: "ALLOW" } });
    expect([s.color, s.access.result]).toEqual(["yellow", "ALLOWED"]);
  });
  it("rojo: vencida", () => {
    const s = computeMemberStatus({ memberActive: true, memberships: [m("2026-05-01", "2026-05-31")], overdueCents: 0, today, settings });
    expect([s.color, s.state, s.access.result]).toEqual(["red", "EXPIRED", "DENIED"]);
  });
  it("congelada: advertencia", () => {
    const s = computeMemberStatus({
      memberActive: true,
      memberships: [m("2026-06-01", "2026-07-15", { freezes: [{ startDate: d("2026-06-08"), days: 10 }] })],
      overdueCents: 0,
      today,
      settings,
    });
    expect([s.state, s.access.result]).toEqual(["FROZEN", "WARNED"]);
  });
  it("dado de baja: denegado", () => {
    const s = computeMemberStatus({ memberActive: false, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 0, today, settings });
    expect(s.access.result).toBe("DENIED");
  });
});

describe("registro de ingresos", () => {
  it("identifica al socio por QR solo dentro de su gimnasio", async () => {
    const member = await createMember(ctx, { firstName: "Leo", lastName: "QR", dni: "40000001" });
    const found = await findMemberByQr(ctx, qrPayload(member.qrToken));
    expect(found.id).toBe(member.id);
    await expect(findMemberByQr(other, qrPayload(member.qrToken))).rejects.toThrow(/no reconocido/);
    await expect(findMemberByQr(ctx, "cualquier cosa")).rejects.toThrow(/no es un QR/);
  });

  it("registra entrada y, con seguimiento de salidas, el segundo escaneo registra la salida", async () => {
    const member = await createMember(ctx, { firstName: "Sol", lastName: "Entra", dni: "40000002" });
    await assignMembership(ctx, { memberId: member.id, planId });
    const entry = await checkIn(ctx, member.id, "QR");
    expect(entry.kind).toBe("ENTRY");
    expect(entry.status.color).toBe("green");
    expect(entry.occupancy?.inside).toBe(1);
    const exit = await checkIn(ctx, member.id, "QR");
    expect(exit.kind).toBe("EXIT");
    const log = await ctx.db.accessLog.findUniqueOrThrow({ where: { id: entry.logId! } });
    expect(log.checkOutAt).not.toBeNull();
  });

  it("deniega una membresía vencida y lo registra como intento", async () => {
    const member = await createMember(ctx, { firstName: "Vero", lastName: "Vencida", dni: "40000003" });
    const today = todayInTz(ctx.settings.timezone);
    await assignMembership(ctx, { memberId: member.id, planId, startDate: toInputDate(addDays(today, -60)) });
    const res = await checkIn(ctx, member.id, "SEARCH");
    expect(res.kind).toBe("DENIED");
    expect(res.status.color).toBe("red");
    expect(await ctx.db.accessLog.count({ where: { memberId: member.id, result: "DENIED" } })).toBe(1);
  });

  it("registrar un ingreso nunca modifica la deuda ni genera pagos", async () => {
    const member = await createMember(ctx, { firstName: "Debe", lastName: "Plata", dni: "40000004" });
    const today = todayInTz(ctx.settings.timezone);
    await assignMembership(ctx, { memberId: member.id, planId, startDate: toInputDate(addDays(today, -10)) });
    const before = await getAccountSummary(ctx.db, member.id, today);
    const res = await checkIn(ctx, member.id, "QR");
    expect(res.status.access.result).toBe("WARNED"); // política por defecto: advertir
    const after = await getAccountSummary(ctx.db, member.id, today);
    expect(after).toEqual(before);
    expect(await ctx.db.payment.count({ where: { memberId: member.id } })).toBe(0);
    await registerPayment(ctx, { memberId: member.id, amountCents: 3_000_000, methodId: transfer });
  });

  it("socio dado de baja: denegado", async () => {
    const member = await createMember(ctx, { firstName: "Ex", lastName: "Socio", dni: "40000005" });
    await assignMembership(ctx, { memberId: member.id, planId });
    await deactivateMember(ctx, member.id, "Se fue");
    const res = await checkIn(ctx, member.id, "SEARCH");
    expect(res.kind).toBe("DENIED");
    const changes = await rawDb.memberStatusChange.count({ where: { memberId: member.id } });
    expect(changes).toBe(1);
  });
});
