import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym, createStaff } from "./support/fixtures";
import { loadMemberContext, loadStaffContext, type MemberContext, type ServiceContext } from "@/server/context";
import { rawDb } from "@/server/db/raw";
import { hashPassword } from "@/server/auth/crypto";
import { createMember, regenerateQr, setMemberPhoto } from "@/server/modules/members/service";
import { createPlan } from "@/server/modules/billing/plans";
import { assignMembership } from "@/server/modules/billing/memberships";
import { applyAutomaticLateFees, applyLateFee, registerPayment, voidCharge } from "@/server/modules/billing/ledger";
import { listPayments } from "@/server/modules/billing/payments-query";
import { checkIn, findMemberByQr, overrideDenied, qrPayload } from "@/server/modules/access/service";
import { dynamicQrCode, qrWindowAt, QR_WINDOW_SECONDS } from "@/server/modules/access/dynamic-qr";
import { getQrCodes, issueUnlockToken, unlockWithPassword, verifyUnlockToken } from "@/server/modules/portal/qr-unlock";
import { getDashboard } from "@/server/modules/dashboard/service";
import { updateRules } from "@/server/modules/settings/service";
import { runTenantJobs } from "@/server/jobs";
import { addDays, todayInTz, toInputDate } from "@/lib/dates";
import { resolvePeriod } from "@/lib/periods";

/** Cambios de docs/REVISION_DECISIONES_1.md (decisiones confirmadas por el dueño). */

let ctx: ServiceContext;
let other: ServiceContext;
let planId: string; // sin tolerancia propia: usa la del gimnasio
let planOwnGrace: string; // tolerancia propia: 3 días
let transfer: string;
let today: Date;
let dni = 70000000;

const withSettings = (c: ServiceContext, patch: Partial<ServiceContext["settings"]>): ServiceContext => ({ ...c, settings: { ...c.settings, ...patch } });
const newMember = () => createMember(ctx, { firstName: "Socio", lastName: String(++dni), dni: String(dni) });
const daysAgo = (n: number) => toInputDate(addDays(today, -n));

beforeAll(async () => {
  await resetDatabase();
  ctx = (await createGym("Revision Gym", ["MEMBERSHIP_FREEZE"])).ctx;
  other = (await createGym("Revision Otro")).ctx;
  planId = (await createPlan(ctx, { name: "Mensual", priceCents: "30000", durationValue: 1, durationUnit: "MONTH", lateFeeCents: "3000" })).id;
  planOwnGrace = (await createPlan(ctx, { name: "Con tolerancia", priceCents: "30000", durationValue: 1, durationUnit: "MONTH", graceDays: 3, lateFeeCents: "3000" })).id;
  transfer = (await ctx.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } })).id;
  today = todayInTz(ctx.settings.timezone);
});

describe("N1 — socio con deuda: tolerancia de días y bloqueo", () => {
  it("valores por defecto: 10 días de tolerancia", () => {
    expect(ctx.settings.debtBlockAfterDays).toBe(10);
  });

  it("dentro del plazo entra con advertencia; pasado el plazo se bloquea; al pagar se habilita solo", async () => {
    const warned = await newMember();
    await assignMembership(ctx, { memberId: warned.id, planId, startDate: daysAgo(5) });
    expect((await checkIn(ctx, warned.id, "SEARCH")).status.access.result).toBe("WARNED");

    const m = await newMember();
    await assignMembership(ctx, { memberId: m.id, planId, startDate: daysAgo(15) });
    const denied = await checkIn(ctx, m.id, "SEARCH");
    expect(denied.kind).toBe("DENIED");
    expect(denied.status.debtBlocked).toBe(true);
    expect(denied.status.overdueCents).toBe(3_000_000);

    await registerPayment(ctx, { memberId: m.id, amountCents: 3_000_000, methodId: transfer });
    const after = await checkIn(ctx, m.id, "SEARCH");
    expect([after.kind, after.status.access.result]).toEqual(["ENTRY", "ALLOWED"]);
  });

  it("un pago parcial que deja deuda dentro del plazo vuelve a habilitar (con advertencia)", async () => {
    const m = await newMember();
    // Dos deudas: la cuota vencida hace 25 días y otro cargo vencido hace 5.
    await assignMembership(ctx, { memberId: m.id, planId, startDate: daysAgo(25) });
    await ctx.db.charge.create({
      data: { tenantId: ctx.tenantId, memberId: m.id, type: "OTHER", description: "Otra", amount: "10000", dueDate: addDays(today, -5) },
    });
    expect((await checkIn(ctx, m.id, "SEARCH")).status.access.result).toBe("DENIED");
    await registerPayment(ctx, { memberId: m.id, amountCents: 3_000_000, methodId: transfer }); // cancela la más antigua (FIFO)
    const res = await checkIn(ctx, m.id, "SEARCH");
    expect([res.status.access.result, res.status.overdueDays]).toEqual(["WARNED", 5]);
  });

  it("un usuario autorizado puede permitir el ingreso por excepción y queda auditado", async () => {
    const m = await newMember();
    await assignMembership(ctx, { memberId: m.id, planId, startDate: daysAgo(20) });
    const denied = await checkIn(ctx, m.id, "SEARCH");
    const authorized = await createStaff(ctx, "admin");
    await overrideDenied(authorized, denied.logId!, "Paga mañana");
    const log = await ctx.db.accessLog.findUniqueOrThrow({ where: { id: denied.logId! } });
    expect(log.result).toBe("WARNED");
    const audit = await ctx.db.auditLog.findFirstOrThrow({ where: { action: "access.override", entityId: denied.logId! } });
    expect(audit.userId).toBe(authorized.userId);
  });
});

describe("N2 — tolerancia para pagar: general del gimnasio y por plan", () => {
  it("el plan sin tolerancia propia usa la del gimnasio; el plan con tolerancia propia, la suya", async () => {
    const gym7 = withSettings(ctx, { defaultGraceDays: 7 });
    const a = await newMember();
    await assignMembership(gym7, { memberId: a.id, planId, startDate: toInputDate(today) });
    const ca = await ctx.db.charge.findFirstOrThrow({ where: { memberId: a.id } });
    expect(ca.dueDate).toEqual(addDays(today, 7));

    const b = await newMember();
    await assignMembership(gym7, { memberId: b.id, planId: planOwnGrace, startDate: toInputDate(today) });
    const cb = await ctx.db.charge.findFirstOrThrow({ where: { memberId: b.id } });
    expect(cb.dueDate).toEqual(addDays(today, 3));
  });

  it("el dueño la configura desde Configuración", async () => {
    await updateRules(other, {
      debtBlockAfterDays: 15,
      expiredAccessPolicy: "DENY",
      frozenAccessPolicy: "DENY",
      dueSoonDays: 5,
      inactivityDays: 30,
      maxCapacity: "",
      defaultGraceDays: 4,
      autoLateFee: true,
      memberCanSeePhoto: true,
      qrBiometricRequired: true,
      printedCredentialEnabled: false,
      freezeMaxDaysPerYear: 30,
      freezeMinDays: 7,
    });
    const s = await rawDb.tenantSettings.findUniqueOrThrow({ where: { tenantId: other.tenantId } });
    expect([s.defaultGraceDays, s.debtBlockAfterDays, s.autoLateFee]).toEqual([4, 15, true]);
    // No toca a otro gimnasio.
    expect((await rawDb.tenantSettings.findUniqueOrThrow({ where: { tenantId: ctx.tenantId } })).defaultGraceDays).toBe(0);
  });
});

describe("N3 — recargo por mora automático", () => {
  it("apagado: no aplica nada (queda el botón manual)", async () => {
    const m = await newMember();
    await assignMembership(ctx, { memberId: m.id, planId, startDate: daysAgo(3) });
    expect(await applyAutomaticLateFees(ctx)).toBe(0);
    expect(await ctx.db.charge.count({ where: { memberId: m.id, type: "LATE_FEE" } })).toBe(0);
  });

  it("encendido: aplica una sola vez por cuota, sin duplicar, y lo audita", async () => {
    const auto = withSettings(ctx, { autoLateFee: true });
    const m = await newMember();
    await assignMembership(ctx, { memberId: m.id, planId, startDate: daysAgo(3) });
    const notYet = await newMember();
    await assignMembership(withSettings(ctx, { defaultGraceDays: 10 }), { memberId: notYet.id, planId, startDate: daysAgo(3) });

    expect(await applyAutomaticLateFees(auto)).toBeGreaterThan(0);
    const fees = await ctx.db.charge.findMany({ where: { memberId: m.id, type: "LATE_FEE" } });
    expect(fees).toHaveLength(1);
    expect(fees[0].amount.toString()).toBe("3000");
    expect(await ctx.db.charge.count({ where: { memberId: notYet.id, type: "LATE_FEE" } })).toBe(0); // todavía en plazo

    // Ejecuciones repetidas y simultáneas no duplican.
    await Promise.all([applyAutomaticLateFees(auto), applyAutomaticLateFees(auto)]);
    expect(await ctx.db.charge.count({ where: { memberId: m.id, type: "LATE_FEE" } })).toBe(1);
    await expect(applyLateFee(ctx, fees[0].lateFeeOfChargeId!)).rejects.toThrow(/Ya se aplicó/);
    expect(await ctx.db.auditLog.count({ where: { action: "charge.create", entityId: fees[0].id } })).toBe(1);

    // Si se anula el recargo, no vuelve a aplicarse solo.
    await voidCharge(ctx, fees[0].id, "Bonificado");
    await applyAutomaticLateFees(auto);
    expect(await ctx.db.charge.count({ where: { memberId: m.id, type: "LATE_FEE" } })).toBe(1);
  });

  it("no aplica a cuotas pagadas ni a planes sin recargo", async () => {
    const auto = withSettings(ctx, { autoLateFee: true });
    const noFeePlan = (await createPlan(ctx, { name: "Sin recargo", priceCents: "10000", durationValue: 1, durationUnit: "MONTH" })).id;
    const a = await newMember();
    await assignMembership(ctx, { memberId: a.id, planId: noFeePlan, startDate: daysAgo(5) });
    const b = await newMember();
    await assignMembership(ctx, { memberId: b.id, planId, startDate: daysAgo(5), payAmount: "30000", payMethodId: transfer });
    await applyAutomaticLateFees(auto);
    expect(await ctx.db.charge.count({ where: { memberId: { in: [a.id, b.id] }, type: "LATE_FEE" } })).toBe(0);
  });

  it("registrar una asistencia nunca genera un recargo", async () => {
    await rawDb.tenantSettings.update({ where: { tenantId: ctx.tenantId }, data: { autoLateFee: true } });
    const auto = (await loadStaffContext(ctx.userId!, ctx.tenantId))!;
    const m = await newMember();
    await assignMembership(auto, { memberId: m.id, planId, startDate: daysAgo(2) });
    await checkIn(auto, m.id, "SEARCH");
    expect(await ctx.db.charge.count({ where: { memberId: m.id, type: "LATE_FEE" } })).toBe(0);
    // Lo aplica la tarea programada, como "Sistema" (sin usuario).
    await runTenantJobs(ctx.tenantId);
    const fee = await ctx.db.charge.findFirstOrThrow({ where: { memberId: m.id, type: "LATE_FEE" } });
    expect(fee.createdById).toBeNull();
    await rawDb.tenantSettings.update({ where: { tenantId: ctx.tenantId }, data: { autoLateFee: false } });
  });
});

describe("N9 — totales financieros: permiso aparte", () => {
  it("el Administrador por defecto no ve totales; el Dueño sí", async () => {
    const admin = await createStaff(ctx, "admin");
    expect(admin.permissions.has("finance.view")).toBe(true);
    expect(admin.permissions.has("finance.totals")).toBe(false);
    expect(ctx.permissions.has("finance.totals")).toBe(true);

    const dAdmin = await getDashboard(admin);
    expect(dAdmin.finance).not.toBeNull();
    expect(dAdmin.finance!.totals).toBeNull();
    const dOwner = await getDashboard(ctx);
    expect(dOwner.finance!.totals).not.toBeNull();
    expect(typeof dOwner.finance!.totals!.profitMonthCents).toBe("number");
  });

  it("los totales de cobros de un período solo con permiso (los del día, sí)", async () => {
    const admin = await createStaff(ctx, "admin");
    const tz = ctx.settings.timezone;
    expect((await listPayments(admin, resolvePeriod({ periodo: "mes" }, tz))).totals).toBeNull();
    expect((await listPayments(admin, resolvePeriod({ periodo: "hoy" }, tz))).totals).not.toBeNull();
    expect((await listPayments(ctx, resolvePeriod({ periodo: "mes" }, tz))).totals).not.toBeNull();
  });

  it("el dueño puede otorgarlo a cualquier rol", async () => {
    const admin = await createStaff(ctx, "admin");
    const role = await rawDb.role.findFirstOrThrow({ where: { tenantId: ctx.tenantId, key: "admin" } });
    await rawDb.role.update({ where: { id: role.id }, data: { permissions: [...role.permissions, "finance.totals"] } });
    const reloaded = (await loadStaffContext(admin.userId!, ctx.tenantId))!;
    expect((await getDashboard(reloaded)).finance!.totals).not.toBeNull();
    await rawDb.role.update({ where: { id: role.id }, data: { permissions: role.permissions } });
  });

  it("sin permiso de finanzas no se calcula nada financiero", async () => {
    const trainer = await createStaff(ctx, "trainer");
    expect((await getDashboard(trainer)).finance).toBeNull();
  });
});

describe("N12 — foto del socio", () => {
  it("solo usuarios con permiso de fotos pueden cambiarla", async () => {
    const m = await newMember();
    const trainer = await createStaff(ctx, "trainer");
    await expect(setMemberPhoto(trainer, m.id, Buffer.from("x"))).rejects.toThrow();
    expect((await ctx.db.member.findUniqueOrThrow({ where: { id: m.id } })).photoId).toBeNull();
  });
});

describe("N14 — QR dinámico", () => {
  const now = Date.now();
  const w = qrWindowAt(now);

  it("acepta el código vigente y no lo deja reutilizar", async () => {
    const m = await newMember();
    const code = dynamicQrCode(m, w);
    expect((await findMemberByQr(ctx, code, now)).id).toBe(m.id);
    await expect(findMemberByQr(ctx, code, now)).rejects.toThrow(/ya se usó/);
    // El código siguiente sí sirve (salida, o el próximo ingreso).
    expect((await findMemberByQr(ctx, dynamicQrCode(m, w + 1), now + QR_WINDOW_SECONDS * 1000)).id).toBe(m.id);
  });

  it("dos lecturas simultáneas del mismo código: solo una pasa", async () => {
    const m = await newMember();
    const code = dynamicQrCode(m, w);
    const results = await Promise.allSettled([findMemberByQr(ctx, code, now), findMemberByQr(ctx, code, now)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("rechaza un código vencido (captura de pantalla vieja)", async () => {
    const m = await newMember();
    await expect(findMemberByQr(ctx, dynamicQrCode(m, w - 3), now)).rejects.toThrow(/venció/);
    // La ventana anterior todavía se acepta (margen de lectura).
    expect((await findMemberByQr(ctx, dynamicQrCode(m, w - 1), now)).id).toBe(m.id);
  });

  it("rechaza códigos alterados o de otro socio", async () => {
    const a = await newMember();
    const b = await newMember();
    const code = dynamicQrCode(a, w);
    const forged = code.replace(a.id, b.id);
    await expect(findMemberByQr(ctx, forged, now)).rejects.toThrow(/no es válido/);
    const sig = code.slice(-16);
    const flipped = code.slice(0, -16) + (sig[0] === "A" ? "B" : "A") + sig.slice(1);
    await expect(findMemberByQr(ctx, flipped, now)).rejects.toThrow(/no es válido/);
  });

  it("un QR de otro gimnasio no existe", async () => {
    const m = await createMember(other, { firstName: "Otro", lastName: "Gym", dni: "71000001" });
    await expect(findMemberByQr(ctx, dynamicQrCode(m, w), now)).rejects.toThrow(/no reconocido/);
  });

  it("regenerar el QR invalida los códigos ya generados", async () => {
    const m = await newMember();
    const code = dynamicQrCode(m, w);
    await regenerateQr(ctx, m.id);
    await expect(findMemberByQr(ctx, code, now)).rejects.toThrow(/no es válido/);
  });

  it("credencial impresa (QR fijo): solo si el gimnasio la habilita", async () => {
    const m = await newMember();
    await expect(findMemberByQr(ctx, qrPayload(m.qrToken))).rejects.toThrow(/no acepta credenciales impresas/);
    expect((await findMemberByQr(withSettings(ctx, { printedCredentialEnabled: true }), qrPayload(m.qrToken))).id).toBe(m.id);
  });
});

describe("N14 — desbloqueo del QR (huella / contraseña)", () => {
  let member: MemberContext;

  beforeAll(async () => {
    const m = await newMember();
    const user = await rawDb.user.create({ data: { email: "qr@revision.test", name: "QR", passwordHash: await hashPassword("clave1234") } });
    await rawDb.member.update({ where: { id: m.id }, data: { userId: user.id } });
    member = (await loadMemberContext(user.id, ctx.tenantId))!;
  });

  it("por defecto el gimnasio exige huella / Face ID", () => {
    expect(member.settings.qrBiometricRequired).toBe(true);
  });

  it("sin desbloqueo no entrega códigos; con desbloqueo entrega el actual y los próximos", async () => {
    expect((await getQrCodes({ sessionId: "s1", member }, null)).status).toBe("locked");
    const token = issueUnlockToken("s1", member.memberId);
    const res = await getQrCodes({ sessionId: "s1", member }, token);
    expect(res.status).toBe("ok");
    if (res.status !== "ok") return;
    expect(res.codes.length).toBeGreaterThanOrEqual(2);
    expect(res.codes[1].window).toBe(res.codes[0].window + 1);
    // Los códigos entregados los acepta recepción.
    expect((await findMemberByQr(ctx, res.codes[0].code, res.serverNow)).id).toBe(member.memberId);
  });

  it("el pase de desbloqueo está atado a la sesión y al socio, y vence", () => {
    const now = Date.now();
    const token = issueUnlockToken("s1", member.memberId, now);
    expect(verifyUnlockToken(token, "s1", member.memberId, now)).toBe(true);
    expect(verifyUnlockToken(token, "otra-sesion", member.memberId, now)).toBe(false);
    expect(verifyUnlockToken(token, "s1", "otro-socio", now)).toBe(false);
    expect(verifyUnlockToken(token, "s1", member.memberId, now + 13 * 60 * 60 * 1000)).toBe(false);
    expect(verifyUnlockToken(token.replace(/.$/, (c) => (c === "A" ? "B" : "A")), "s1", member.memberId, now)).toBe(false);
  });

  it("alternativa con contraseña", async () => {
    await expect(unlockWithPassword({ sessionId: "s1", member }, "incorrecta")).rejects.toThrow(/incorrecta/);
    const token = await unlockWithPassword({ sessionId: "s1", member }, "clave1234");
    expect(verifyUnlockToken(token, "s1", member.memberId)).toBe(true);
  });

  it("si el gimnasio lo desactiva, el QR se muestra sin huella", async () => {
    const relaxed = { ...member, settings: { ...member.settings, qrBiometricRequired: false } };
    expect((await getQrCodes({ sessionId: "s1", member: relaxed }, null)).status).toBe("ok");
  });
});
