import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym, createStaff } from "./support/fixtures";
import { rawDb } from "@/server/db/raw";
import type { ServiceContext } from "@/server/context";
import { savePaymentMethod, setModules, updateIdentity, updateRules } from "@/server/modules/settings/service";

let a: ServiceContext;
let b: ServiceContext;

beforeAll(async () => {
  await resetDatabase();
  a = (await createGym("Conf A")).ctx;
  b = (await createGym("Conf B")).ctx;
});

const identity = { primaryColor: "#FF0000", displayName: "Nuevo nombre" };

describe("configuración del gimnasio", () => {
  it("solo con settings.manage", async () => {
    const reception = await createStaff(a, "reception");
    await expect(updateIdentity(reception, identity)).rejects.toThrow(/permiso/i);
  });

  it("cambia solo la configuración del propio gimnasio y lo audita", async () => {
    await updateIdentity(a, identity);
    const [sa, sb] = await Promise.all([rawDb.tenantSettings.findUniqueOrThrow({ where: { tenantId: a.tenantId } }), rawDb.tenantSettings.findUniqueOrThrow({ where: { tenantId: b.tenantId } })]);
    expect(sa.primaryColor).toBe("#FF0000");
    expect(sb.primaryColor).not.toBe("#FF0000");
    expect(await rawDb.auditLog.count({ where: { tenantId: a.tenantId, action: "settings.update" } })).toBe(1);
  });

  it("valida color y reglas", async () => {
    await expect(updateIdentity(a, { primaryColor: "rojo" })).rejects.toThrow();
    await expect(
      updateRules(a, {
        debtBlockAfterDays: 10,
        expiredAccessPolicy: "DENY",
        frozenAccessPolicy: "DENY",
        dueSoonDays: 3,
        inactivityDays: 30,
        maxCapacity: "",
        defaultGraceDays: 0,
        autoLateFee: false,
        memberCanSeePhoto: true,
        qrBiometricRequired: true,
        printedCredentialEnabled: false,
        freezeMaxDaysPerYear: 10,
        freezeMinDays: 20,
      }),
    ).rejects.toThrow(/mínimo de congelamiento/);
  });

  it("módulos: ignora los no disponibles y exige dependencias", async () => {
    await expect(setModules(a, ["CAPACITY"])).rejects.toThrow(/seguimiento de salidas/);
    await setModules(a, ["EXIT_TRACKING", "CAPACITY", "INVENTORY"]);
    const t = await rawDb.tenant.findUniqueOrThrow({ where: { id: a.tenantId } });
    expect([...t.enabledModules].sort()).toEqual(["CAPACITY", "EXIT_TRACKING"]);
    const tb = await rawDb.tenant.findUniqueOrThrow({ where: { id: b.tenantId } });
    expect(tb.enabledModules).not.toContain("CAPACITY");
  });

  it("no deja el gimnasio sin medio de pago en efectivo", async () => {
    const cash = await a.db.paymentMethod.findFirstOrThrow({ where: { isCash: true } });
    await expect(savePaymentMethod(a, cash.id, { name: cash.name, isCash: false, active: true })).rejects.toThrow(/efectivo/);
  });

  it("no puede editar un medio de pago de otro gimnasio", async () => {
    const foreign = await b.db.paymentMethod.findFirstOrThrow({ where: { isCash: false } });
    await expect(savePaymentMethod(a, foreign.id, { name: "Hackeado", isCash: false, active: true })).rejects.toThrow();
    expect((await rawDb.paymentMethod.findUniqueOrThrow({ where: { id: foreign.id } })).name).not.toBe("Hackeado");
  });
});
