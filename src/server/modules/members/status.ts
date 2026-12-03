import type { DebtAccessPolicy, AccessResult } from "@/generated/prisma/enums";
import { addDays, diffDays } from "@/lib/dates";

/**
 * Cálculo del estado de un socio (membresía + deuda) y de la decisión de acceso.
 * Es una función PURA: recibe los datos y devuelve el estado. Se usa en recepción, listados, dashboard y portal,
 * así todos muestran exactamente lo mismo. Ver reglas en docs/DECISIONES.md (N1, N6, N7, N8).
 *
 * N1 (confirmada): con deuda vencida el socio entra con advertencia mientras la deuda más antigua no supere
 * `debtBlockAfterDays` días; pasado ese plazo se bloquea. Al pagar, el acceso se recalcula solo (no hay estado guardado).
 * N7 (confirmada): con la membresía congelada se aplica `frozenAccessPolicy` (por defecto, bloquear).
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
  freezes?: { startDate: Date; days: number }[];
};

export type StatusInput = {
  memberActive: boolean;
  memberships: MembershipLike[];
  /** Deuda vencida (centavos): cargos con vencimiento anterior a hoy y saldo pendiente. */
  overdueCents: number;
  /** Vencimiento de la cuota impaga más antigua (null si no hay deuda vencida). */
  oldestOverdueDue?: Date | null;
  today: Date;
  settings: {
    dueSoonDays: number;
    debtBlockAfterDays: number;
    expiredAccessPolicy: DebtAccessPolicy;
    frozenAccessPolicy: DebtAccessPolicy;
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
  /** Días que lleva vencida la deuda más antigua. */
  overdueDays: number | null;
  /** El ingreso está bloqueado por deuda (superó el plazo tolerado). */
  debtBlocked: boolean;
  /** Último día de congelamiento, si hoy está congelada. */
  frozenUntil: Date | null;
  access: { result: AccessResult; reason: string | null };
};

function frozenUntilOn(m: MembershipLike, day: Date): Date | null {
  const f = (m.freezes ?? []).find((x) => day >= x.startDate && day < addDays(x.startDate, x.days));
  return f ? addDays(f.startDate, f.days - 1) : null;
}

const SEVERITY: Record<AccessResult, number> = { ALLOWED: 0, WARNED: 1, DENIED: 2 };

function fmt(d: Date) {
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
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

  const overdueDays = overdueCents > 0 && input.oldestOverdueDue ? diffDays(input.oldestOverdueDue, today) : null;
  const debtBlocked = overdueDays !== null && overdueDays > settings.debtBlockAfterDays;
  const base = { current, latest, overdueCents, overdueDays, debtBlocked, frozenUntil: null as Date | null };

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

  const frozenUntil = frozenUntilOn(current, today);
  const timeState: MembershipState = frozenUntil ? "FROZEN" : daysLeft <= settings.dueSoonDays ? "DUE_SOON" : "ACTIVE";

  // Cada condición propone un resultado; gana el más restrictivo (ante empate, la deuda: es lo que se puede resolver en el momento).
  type Candidate = { result: AccessResult; label: string; reason: string };
  const candidates: Candidate[] = [];
  if (overdueCents > 0) {
    candidates.push(
      debtBlocked
        ? { result: "DENIED", label: "Acceso bloqueado por deuda", reason: `Deuda vencida hace ${overdueDays} días (tolerancia: ${settings.debtBlockAfterDays}).` }
        : {
            result: "WARNED",
            label: "Tiene deuda pendiente",
            reason: `Deuda vencida hace ${overdueDays ?? 0} días. Se bloquea pasados ${settings.debtBlockAfterDays} días.`,
          },
    );
  }
  if (frozenUntil) {
    const result = policyToResult(settings.frozenAccessPolicy);
    candidates.push({ result, label: `Membresía congelada hasta el ${fmt(frozenUntil)}`, reason: `La membresía está congelada hasta el ${fmt(frozenUntil)}.` });
  }
  const worst = candidates.sort((a, b) => SEVERITY[b.result] - SEVERITY[a.result])[0];
  if (worst) {
    return {
      ...base,
      frozenUntil,
      state: timeState,
      color: worst.result === "DENIED" ? "red" : worst.result === "WARNED" ? "yellow" : daysLeft <= settings.dueSoonDays ? "yellow" : "green",
      label: worst.label,
      daysLeft,
      access: { result: worst.result, reason: worst.result === "ALLOWED" ? null : worst.reason },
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
