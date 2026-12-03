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

const settings = { dueSoonDays: 5, debtBlockAfterDays: 10, expiredAccessPolicy: "DENY" as const, frozenAccessPolicy: "DENY" as const };
const d = (s: string) => parseCalendarDate(s)!;

describe("semáforo y reglas de acceso (función pura)", () => {
  const today = d("2026-06-10");
  const m = (start: string, end: string, extra = {}) => ({ id: start, startDate: d(start), endDate: d(end), status: "ACTIVE" as const, ...extra });
  const base = { memberActive: true, today, settings };

  it("verde: al día", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 0 });
    expect([s.color, s.access.result]).toEqual(["green", "ALLOWED"]);
  });
  it("amarillo: próximo a vencer", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-05-14", "2026-06-13")], overdueCents: 0 });
    expect([s.color, s.state, s.daysLeft]).toEqual(["yellow", "DUE_SOON", 3]);
  });
  it("una renovación cargada evita el aviso de vencimiento", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-05-14", "2026-06-13"), m("2026-06-14", "2026-07-13")], overdueCents: 0 });
    expect(s.color).toBe("green");
  });

  // N1 (confirmada): tolerancia de días de deuda.
  it("deuda dentro de la tolerancia: entra con advertencia (amarillo)", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 100, oldestOverdueDue: d("2026-05-31") });
    expect([s.color, s.access.result, s.overdueDays, s.debtBlocked]).toEqual(["yellow", "WARNED", 10, false]);
  });
  it("deuda que supera la tolerancia: bloqueado (rojo)", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 100, oldestOverdueDue: d("2026-05-30") });
    expect([s.color, s.access.result, s.overdueDays, s.debtBlocked]).toEqual(["red", "DENIED", 11, true]);
    expect(s.label).toMatch(/bloqueado por deuda/);
  });
  it("tolerancia 0: se bloquea apenas vence", () => {
    const s = computeMemberStatus({
      ...base,
      settings: { ...settings, debtBlockAfterDays: 0 },
      memberships: [m("2026-06-01", "2026-06-30")],
      overdueCents: 100,
      oldestOverdueDue: d("2026-06-09"),
    });
    expect(s.access.result).toBe("DENIED");
  });
  it("cuenta desde la deuda impaga MÁS antigua", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 100, oldestOverdueDue: d("2026-04-01") });
    expect(s.overdueDays).toBe(70);
  });

  it("rojo: vencida (sin cambios)", () => {
    const s = computeMemberStatus({ ...base, memberships: [m("2026-05-01", "2026-05-31")], overdueCents: 0 });
    expect([s.color, s.state, s.access.result]).toEqual(["red", "EXPIRED", "DENIED"]);
  });

  // N7 (confirmada): congelada, configurable; por defecto bloquea.
  const frozen = [m("2026-06-01", "2026-07-15", { freezes: [{ startDate: d("2026-06-08"), days: 10 }] })];
  it("congelada: por defecto bloquea e informa hasta cuándo", () => {
    const s = computeMemberStatus({ ...base, memberships: frozen, overdueCents: 0 });
    expect([s.state, s.access.result, s.color]).toEqual(["FROZEN", "DENIED", "red"]);
    expect(s.frozenUntil).toEqual(d("2026-06-17"));
    expect(s.label).toBe("Membresía congelada hasta el 17/06/2026");
  });
  it("congelada: permitir con advertencia / permitir", () => {
    const warn = computeMemberStatus({ ...base, settings: { ...settings, frozenAccessPolicy: "WARN" }, memberships: frozen, overdueCents: 0 });
    expect([warn.access.result, warn.color]).toEqual(["WARNED", "yellow"]);
    const allow = computeMemberStatus({ ...base, settings: { ...settings, frozenAccessPolicy: "ALLOW" }, memberships: frozen, overdueCents: 0 });
    expect(allow.access.result).toBe("ALLOWED");
  });
  it("congelada con deuda bloqueada: gana el bloqueo por deuda", () => {
    const s = computeMemberStatus({
      ...base,
      settings: { ...settings, frozenAccessPolicy: "ALLOW" },
      memberships: frozen,
      overdueCents: 100,
      oldestOverdueDue: d("2026-05-01"),
    });
    expect([s.access.result, s.debtBlocked]).toEqual(["DENIED", true]);
  });
  it("dado de baja: denegado", () => {
    const s = computeMemberStatus({ ...base, memberActive: false, memberships: [m("2026-06-01", "2026-06-30")], overdueCents: 0 });
    expect(s.access.result).toBe("DENIED");
  });
});

describe("registro de ingresos", () => {
  it("credencial impresa: identifica al socio solo dentro de su gimnasio (si el gimnasio la habilitó)", async () => {
    const member = await createMember(ctx, { firstName: "Leo", lastName: "QR", dni: "40000001" });
    const printed = { ...ctx, settings: { ...ctx.settings, printedCredentialEnabled: true } };
    const found = await findMemberByQr(printed, qrPayload(member.qrToken));
    expect(found.id).toBe(member.id);
    await expect(findMemberByQr({ ...other, settings: { ...other.settings, printedCredentialEnabled: true } }, qrPayload(member.qrToken))).rejects.toThrow(/no reconocido/);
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
