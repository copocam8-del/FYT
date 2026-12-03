import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym } from "./support/fixtures";
import { rawDb } from "@/server/db/raw";
import { loadMemberContext, type MemberContext, type ServiceContext } from "@/server/context";
import { createMember } from "@/server/modules/members/service";
import { registerPayment } from "@/server/modules/billing/ledger";
import { getPortalHome, getPortalPayments, getPortalReceipt } from "@/server/modules/portal/service";

let gym: ServiceContext;
let other: ServiceContext;
let ana: MemberContext;
let bePaymentId: string;
let otherGymPaymentId: string;

async function memberWithUser(ctx: ServiceContext, dni: string, email: string) {
  const m = await createMember(ctx, { firstName: "Socio", lastName: dni, dni });
  const user = await rawDb.user.create({ data: { email, name: dni } });
  await rawDb.member.update({ where: { id: m.id }, data: { userId: user.id } });
  return { member: m, user };
}

beforeAll(async () => {
  await resetDatabase();
  gym = (await createGym("Portal A")).ctx;
  other = (await createGym("Portal B")).ctx;
  const method = await gym.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });
  const otherMethod = await other.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });

  const a = await memberWithUser(gym, "80000001", "ana@portal.test");
  const b = await memberWithUser(gym, "80000002", "be@portal.test");
  await registerPayment(gym, { memberId: a.member.id, amountCents: 100_00, methodId: method.id });
  bePaymentId = (await registerPayment(gym, { memberId: b.member.id, amountCents: 200_00, methodId: method.id })).id;

  const c = await createMember(other, { firstName: "Otro", lastName: "Gym", dni: "80000001" });
  otherGymPaymentId = (await registerPayment(other, { memberId: c.id, amountCents: 300_00, methodId: otherMethod.id })).id;

  ana = (await loadMemberContext(a.user.id, gym.tenantId))!;
});

describe("portal del socio", () => {
  it("el socio solo ve sus propios pagos", async () => {
    const { payments } = await getPortalPayments(ana);
    expect(payments).toHaveLength(1);
    expect(payments[0].memberId).toBe(ana.memberId);
  });

  it("no puede abrir el comprobante de otro socio del mismo gimnasio", async () => {
    expect(await getPortalReceipt(ana, bePaymentId)).toBeNull();
  });

  it("no puede abrir el comprobante de un socio de otro gimnasio", async () => {
    expect(await getPortalReceipt(ana, otherGymPaymentId)).toBeNull();
  });

  it("un usuario sin socio en ese gimnasio no obtiene contexto", async () => {
    const user = await rawDb.user.findUniqueOrThrow({ where: { email: "ana@portal.test" } });
    expect(await loadMemberContext(user.id, other.tenantId)).toBeNull();
  });

  it("la portada muestra saldo a favor cuando pagó sin cargos", async () => {
    const home = await getPortalHome(ana);
    expect(home.account.balanceCents).toBe(-100_00);
    expect(home.status.state).toBe("NONE");
  });
});
