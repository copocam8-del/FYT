import type { DebtAccessPolicy, AccessResult } from "@/generated/prisma/enums";
import { addDays, diffDays } from "@/lib/dates";

/**
 * Cálculo del estado de un socio (membresía + deuda) y de la decisión de acceso.
 * Es una función PURA: recibe los datos y devuelve el estado. Se usa en recepción, listados, dashboard y portal,
 * así todos muestran exactamente lo mismo. Ver reglas en docs/DECISIONES.md (N1, N6, N7, N8).
 */

export type MembershipState =
  | "ACTIVE" // al día
  | "DUE_SOON" // vence pronto
  | "FROZEN" // congelada hoy
  | "EXPIRED" // vencida
  | "NOT_STARTED" // tiene una membresía que empieza más adelante
  | "NONE"; // nunca tuvo membresía

export type StatusColor = "green" | "yellow" | "red";

export type MembershipLike = {
  id: string;
  startDate: Date;
  endDate: Date;
  status: "ACTIVE" | "CANCELLED";
  planName?: string;
  planDebtPolicy?: DebtAccessPolicy | null;
  freezes?: { startDate: Date; days: number }[];
};

export type StatusInput = {
  memberActive: boolean;
  memberships: MembershipLike[];
  /** Deuda vencida (centavos): cargos con vencimiento anterior a hoy y saldo pendiente. */
  overdueCents: number;
  today: Date;
  settings: {
    dueSoonDays: number;
    debtAccessPolicy: DebtAccessPolicy;
    expiredAccessPolicy: DebtAccessPolicy;
  };
};

export type MemberStatus = {
  state: MembershipState;
  color: StatusColor;
  label: string;
  current: MembershipLike | null;
  /** Última membresía (vigente o no) para mostrar el vencimiento. */
  latest: MembershipLike | null;
  daysLeft: number | null;
  overdueCents: number;
  access: { result: AccessResult; reason: string | null };
};

function isFrozenOn(m: MembershipLike, day: Date): boolean {
  return (m.freezes ?? []).some((f) => day >= f.startDate && day < addDays(f.startDate, f.days));
}

function policyToResult(policy: DebtAccessPolicy): AccessResult {
  return policy === "DENY" ? "DENIED" : policy === "WARN" ? "WARNED" : "ALLOWED";
}

export function computeMemberStatus(input: StatusInput): MemberStatus {
  const { today, settings, overdueCents } = input;
  const valid = input.memberships.filter((m) => m.status === "ACTIVE");
  const current =
    valid
      .filter((m) => m.startDate <= today && m.endDate >= today)
      .sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0] ?? null;
  const latest = [...valid].sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0] ?? null;
  const future = valid.filter((m) => m.startDate > today).sort((a, b) => a.startDate.getTime() - b.startDate.getTime())[0];

  const base = { current, latest, overdueCents };

  if (!input.memberActive) {
    return {
      ...base,
      state: current ? "ACTIVE" : "EXPIRED",
      color: "red",
      label: "Socio dado de baja",
      daysLeft: null,
      access: { result: "DENIED", reason: "El socio está dado de baja." },
    };
  }

  if (!current) {
    const state: MembershipState = future ? "NOT_STARTED" : latest ? "EXPIRED" : "NONE";
    const result = policyToResult(settings.expiredAccessPolicy);
    const label = future ? "Membresía aún no iniciada" : latest ? "Membresía vencida" : "Sin membresía";
    const reason = future
      ? "Su membresía todavía no comenzó."
      : latest
        ? "La membresía está vencida."
        : "No tiene una membresía asignada.";
    return { ...base, state, color: "red", label, daysLeft: null, access: { result, reason } };
  }

  // Desde acá: membresía vigente. "daysLeft" cuenta también las renovaciones ya cargadas.
  const coveredUntil = valid
    .filter((m) => m.endDate >= current.endDate)
    .reduce((acc, m) => (m.startDate <= addDays(acc, 1) && m.endDate > acc ? m.endDate : acc), current.endDate);
  const daysLeft = diffDays(today, coveredUntil);

  if (overdueCents > 0) {
    const policy = current.planDebtPolicy ?? settings.debtAccessPolicy;
    const result = policyToResult(policy);
    return {
      ...base,
      state: isFrozenOn(current, today) ? "FROZEN" : daysLeft <= settings.dueSoonDays ? "DUE_SOON" : "ACTIVE",
      color: result === "DENIED" ? "red" : "yellow",
      label: result === "DENIED" ? "Acceso restringido por deuda" : "Tiene deuda pendiente",
      daysLeft,
      access: { result, reason: "Tiene deuda vencida." },
    };
  }

  if (isFrozenOn(current, today)) {
    return {
      ...base,
      state: "FROZEN",
      color: "yellow",
      label: "Membresía congelada",
      daysLeft,
      access: { result: "WARNED", reason: "La membresía está congelada." },
    };
  }

  if (daysLeft <= settings.dueSoonDays) {
    return {
      ...base,
      state: "DUE_SOON",
      color: "yellow",
      label: daysLeft === 0 ? "Vence hoy" : `Vence en ${daysLeft} día${daysLeft === 1 ? "" : "s"}`,
      daysLeft,
      access: { result: "ALLOWED", reason: null },
    };
  }

  return { ...base, state: "ACTIVE", color: "green", label: "Al día", daysLeft, access: { result: "ALLOWED", reason: null } };
}
