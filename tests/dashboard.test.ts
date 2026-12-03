import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import type { ServiceContext } from "@/server/context";
import { createMember } from "@/server/modules/members/service";
import { registerPayment } from "@/server/modules/billing/ledger";
import { checkIn } from "@/server/modules/access/service";
import { getDashboard } from "@/server/modules/dashboard/service";

let a: ServiceContext;
let b: ServiceContext;

beforeAll(async () => {
  await resetDatabase();
  a = (await createGym("Dash A")).ctx;
  b = (await createGym("Dash B")).ctx;
  for (const [ctx, amount, dni] of [
    [a, 1_000_000, "70000001"],
    [b, 9_900_000, "70000002"],
  ] as const) {
    const m = await createMember(ctx, { firstName: "X", lastName: "Y", dni });
    const method = await ctx.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });
    await registerPayment(ctx, { memberId: m.id, amountCents: amount, methodId: method.id });
    await checkIn(ctx, m.id, "SEARCH");
  }
});

describe("dashboard", () => {
  it("las consultas SQL agregadas solo cuentan datos del propio gimnasio", async () => {
    const da = await getDashboard(a);
    const db = await getDashboard(b);
    expect(da.finance!.todayCents).toBe(1_000_000);
    expect(db.finance!.todayCents).toBe(9_900_000);
    expect(da.finance!.totals!.daily.reduce((s: number, p) => s + p.value, 0)).toBe(10_000);
    expect(db.finance!.totals!.daily.reduce((s: number, p) => s + p.value, 0)).toBe(99_000);
    expect(da.attendance.hours.reduce((s, p) => s + p.value, 0)).toBe(0); // socio sin plan: ingreso denegado
    expect(da.members.total).toBe(1);
    expect(da.members.withoutCurrent).toBe(1);
  });
});
