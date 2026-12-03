import type { TenantSettings } from "@/generated/prisma/client";
import type { TenantDb, TenantTx } from "@/server/db/tenant";
import { todayInTz } from "@/lib/dates";
import { overdueFromCharges } from "@/server/modules/billing/ledger";
import { computeMemberStatus, type MembershipLike, type MemberStatus } from "./status";

type Db = TenantDb | TenantTx;

export const membershipStatusInclude = {
  plan: { select: { name: true, debtAccessPolicy: true } },
  freezes: { select: { startDate: true, days: true } },
} as const;

type MembershipRow = {
  id: string;
  startDate: Date;
  endDate: Date;
  status: "ACTIVE" | "CANCELLED";
  plan: { name: string; debtAccessPolicy: MembershipLike["planDebtPolicy"] };
  freezes: { startDate: Date; days: number }[];
};

export function toMembershipLike(m: MembershipRow): MembershipLike {
  return {
    id: m.id,
    startDate: m.startDate,
    endDate: m.endDate,
    status: m.status,
    planName: m.plan.name,
    planDebtPolicy: m.plan.debtAccessPolicy,
    freezes: m.freezes,
  };
}

/** Estado a partir de datos ya cargados (para listados, sin consultas extra). */
export function statusFromLoaded(
  settings: TenantSettings,
  member: {
    status: "ACTIVE" | "INACTIVE";
    memberships: MembershipRow[];
    charges: { amount: unknown; paidAmount: unknown; dueDate: Date }[];
  },
  today = todayInTz(settings.timezone),
): MemberStatus {
  return computeMemberStatus({
    memberActive: member.status === "ACTIVE",
    memberships: member.memberships.map(toMembershipLike),
    overdueCents: overdueFromCharges(member.charges, today),
    today,
    settings,
  });
}

/** Carga y calcula el estado de un socio. */
export async function loadMemberStatus(db: Db, settings: TenantSettings, memberId: string): Promise<MemberStatus | null> {
  const member = await db.member.findUnique({
    where: { id: memberId },
    include: {
      memberships: { where: { status: "ACTIVE" }, orderBy: { endDate: "desc" }, take: 6, include: membershipStatusInclude },
      charges: { where: { status: { in: ["PENDING", "PARTIAL"] } }, select: { amount: true, paidAmount: true, dueDate: true } },
    },
  });
  if (!member) return null;
  return statusFromLoaded(settings, member);
}
