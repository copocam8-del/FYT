import { z } from "zod";
import type { AccessMethod } from "@/generated/prisma/enums";
import { assertCan, type ServiceContext } from "@/server/context";
import { audit } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { loadMemberStatus } from "@/server/modules/members/load-status";
import type { MemberStatus } from "@/server/modules/members/status";
import { getAccountSummary } from "@/server/modules/billing/ledger";
import { startOfDayInTz, todayInTz } from "@/lib/dates";
import { checkDynamicQr, parseDynamicQr } from "./dynamic-qr";

/**
 * CONTROL DE ACCESO (sección 7)
 *
 * - El portal muestra un QR DINÁMICO que cambia cada 30 s (ver dynamic-qr.ts). La credencial impresa
 *   (QR fijo con Member.qrToken) solo se acepta si el gimnasio la habilitó.
 * - El socio se busca SOLO dentro del gimnasio de la sesión: un QR de otro gimnasio simplemente "no existe".
 * - Registrar un ingreso NUNCA modifica deudas ni genera pagos.
 * - Con seguimiento de salidas activo, un segundo escaneo del socio que está adentro registra la salida.
 */

/** Un ingreso sin salida se considera "adentro" solo durante este tiempo (olvidos de salida). */
export const MAX_STAY_HOURS = 6;

export const QR_PREFIX = "FYT:";

/** Contenido de la credencial impresa (QR fijo). */
export function qrPayload(qrToken: string) {
  return `${QR_PREFIX}${qrToken}`;
}

export function parseQrPayload(raw: string): string | null {
  const value = raw.trim();
  const token = value.startsWith(QR_PREFIX) ? value.slice(QR_PREFIX.length) : value;
  return /^[A-Za-z0-9_-]{16,64}$/.test(token) ? token : null;
}

export type CheckInCard = {
  kind: "ENTRY" | "EXIT" | "DENIED";
  logId: string | null;
  member: {
    id: string;
    number: number;
    firstName: string;
    lastName: string;
    dni: string;
    photoId: string | null;
  };
  status: MemberStatus;
  lastPayment: { amount: string; paidAt: Date } | null;
  lastVisit: Date | null;
  balanceCents: number;
  occupancy: { inside: number; capacity: number | null } | null;
  at: Date;
};

function insideSince() {
  return new Date(Date.now() - MAX_STAY_HOURS * 60 * 60 * 1000);
}

async function occupancy(ctx: ServiceContext) {
  if (!ctx.modules.has("EXIT_TRACKING")) return null;
  const inside = await ctx.db.accessLog.count({
    where: { result: { not: "DENIED" }, checkOutAt: null, checkInAt: { gte: insideSince() } },
  });
  const capacity = ctx.modules.has("CAPACITY") ? ctx.settings.maxCapacity : null;
  return { inside, capacity };
}

const QR_ERRORS = {
  TAMPERED: "El código no es válido.",
  EXPIRED: "El código venció. Pedile al socio que vuelva a abrir el QR en la app.",
  REUSED: "Ese código ya se usó. Pedile al socio que muestre el QR actualizado en la app.",
} as const;

/**
 * Busca al socio por el contenido escaneado del QR y "consume" el código dinámico (no se puede volver a usar).
 * Rechaza códigos vencidos, alterados o repetidos, y la credencial impresa si el gimnasio no la permite.
 */
export async function findMemberByQr(ctx: ServiceContext, raw: string, nowMs = Date.now()) {
  assertCan(ctx, "access.checkin");
  const dynamic = parseDynamicQr(raw);
  if (dynamic) {
    const member = await ctx.db.member.findUnique({ where: { id: dynamic.memberId } });
    if (!member) throw new NotFoundError("QR no reconocido en este gimnasio.");
    const check = checkDynamicQr(dynamic, member, nowMs);
    if (check !== "OK") throw new AppError(QR_ERRORS[check], `QR_${check}`);
    // Consumo atómico: si dos lecturas del mismo código llegan juntas, solo una gana.
    const consumed = await ctx.db.member.updateMany({
      where: { id: member.id, OR: [{ lastQrWindow: null }, { lastQrWindow: { lt: dynamic.window } }] },
      data: { lastQrWindow: dynamic.window },
    });
    if (consumed.count === 0) throw new AppError(QR_ERRORS.REUSED, "QR_REUSED");
    return member;
  }
  const token = parseQrPayload(raw);
  if (!token) throw new ValidationError("El código leído no es un QR de socio válido.");
  const member = await ctx.db.member.findFirst({ where: { qrToken: token } });
  if (!member) throw new NotFoundError("QR no reconocido en este gimnasio.");
  if (!ctx.settings.printedCredentialEnabled) {
    throw new AppError("Este gimnasio no acepta credenciales impresas. El socio tiene que mostrar el QR de la app (o buscalo por nombre o DNI).", "QR_PRINTED_DISABLED");
  }
  return member;
}

/**
 * Registra el paso del socio por recepción y devuelve todo lo que recepción tiene que ver.
 * El resultado (permitido / con advertencia / denegado) sale de las reglas del gimnasio.
 */
export async function checkIn(ctx: ServiceContext, memberId: string, method: AccessMethod): Promise<CheckInCard> {
  assertCan(ctx, "access.checkin");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  const status = await loadMemberStatus(ctx.db, ctx.settings, memberId);
  if (!status) throw new NotFoundError("Socio no encontrado.");
  const now = new Date();

  const [lastVisit, lastPayment, account] = await Promise.all([
    ctx.db.accessLog.findFirst({
      where: { memberId, result: { not: "DENIED" } },
      orderBy: { checkInAt: "desc" },
    }),
    ctx.db.payment.findFirst({ where: { memberId, status: "VALID" }, orderBy: { paidAt: "desc" } }),
    getAccountSummary(ctx.db, memberId, todayInTz(ctx.settings.timezone)),
  ]);

  let kind: CheckInCard["kind"];
  let logId: string | null = null;

  const openVisit =
    ctx.modules.has("EXIT_TRACKING") && lastVisit && !lastVisit.checkOutAt && lastVisit.checkInAt >= insideSince() ? lastVisit : null;

  if (openVisit) {
    // Segundo escaneo con el socio adentro: se registra la salida.
    await ctx.db.accessLog.update({ where: { id: openVisit.id }, data: { checkOutAt: now } });
    kind = "EXIT";
    logId = openVisit.id;
  } else {
    const log = await ctx.db.accessLog.create({
      data: {
        tenantId: ctx.tenantId,
        memberId,
        checkInAt: now,
        method,
        result: status.access.result,
        reason: status.access.reason,
        createdById: ctx.userId,
      },
    });
    kind = status.access.result === "DENIED" ? "DENIED" : "ENTRY";
    logId = log.id;
  }

  return {
    kind,
    logId,
    member: {
      id: member.id,
      number: member.number,
      firstName: member.firstName,
      lastName: member.lastName,
      dni: member.dni,
      photoId: member.photoId,
    },
    status,
    lastPayment: lastPayment ? { amount: lastPayment.amount.toString(), paidAt: lastPayment.paidAt } : null,
    lastVisit: lastVisit?.checkInAt ?? null,
    balanceCents: account.balanceCents,
    occupancy: await occupancy(ctx),
    at: now,
  };
}

/** Permite el ingreso de un socio que fue denegado (decisión de recepción con permiso de corrección). */
export async function overrideDenied(ctx: ServiceContext, logId: string, reason: string) {
  assertCan(ctx, "access.correct");
  const log = await ctx.db.accessLog.findUnique({ where: { id: logId } });
  if (!log) throw new NotFoundError("Registro no encontrado.");
  if (log.result !== "DENIED") throw new AppError("El ingreso no estaba denegado.");
  await ctx.db.$transaction(async (tx) => {
    await tx.accessLog.update({
      where: { id: logId },
      data: { result: "WARNED", reason: `Autorizado manualmente: ${reason.trim() || "sin motivo"}`, correctedById: ctx.userId, correctedAt: new Date() },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "access.override",
      entity: "AccessLog",
      entityId: logId,
      before: { result: "DENIED", reason: log.reason, memberId: log.memberId },
      after: { result: "WARNED", reason },
      ip: ctx.ip,
    });
  });
}

export const correctLogSchema = z.object({
  checkOutAt: z.string().min(1, "Requerido"),
  reason: z.string().trim().min(3, "Indicá el motivo").max(300),
});

/** Corrige la hora de salida (olvidos). Solo usuarios autorizados; queda auditado. */
export async function correctCheckOut(ctx: ServiceContext, logId: string, input: { checkOutAt: Date; reason: string }) {
  assertCan(ctx, "access.correct");
  const log = await ctx.db.accessLog.findUnique({ where: { id: logId } });
  if (!log) throw new NotFoundError("Registro no encontrado.");
  if (input.checkOutAt <= log.checkInAt) throw new ValidationError("La salida tiene que ser posterior al ingreso.");
  if (input.checkOutAt > new Date()) throw new ValidationError("La salida no puede ser futura.");
  await ctx.db.$transaction(async (tx) => {
    await tx.accessLog.update({
      where: { id: logId },
      data: { checkOutAt: input.checkOutAt, correctedById: ctx.userId, correctedAt: new Date() },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "access.correct",
      entity: "AccessLog",
      entityId: logId,
      before: { checkOutAt: log.checkOutAt },
      after: { checkOutAt: input.checkOutAt, reason: input.reason },
      ip: ctx.ip,
    });
  });
}

/** Registra la salida manual de un socio que está adentro. */
export async function checkOut(ctx: ServiceContext, logId: string) {
  assertCan(ctx, "access.checkin");
  const log = await ctx.db.accessLog.findUnique({ where: { id: logId } });
  if (!log || log.checkOutAt || log.result === "DENIED") throw new AppError("El registro no está abierto.");
  await ctx.db.accessLog.update({ where: { id: logId }, data: { checkOutAt: new Date() } });
}

/** Personas dentro del gimnasio ahora (requiere seguimiento de salidas). */
export async function peopleInside(ctx: ServiceContext) {
  assertCan(ctx, "access.checkin");
  if (!ctx.modules.has("EXIT_TRACKING")) return [];
  return ctx.db.accessLog.findMany({
    where: { result: { not: "DENIED" }, checkOutAt: null, checkInAt: { gte: insideSince() } },
    orderBy: { checkInAt: "desc" },
    include: { member: { select: { id: true, firstName: true, lastName: true, photoId: true, number: true } } },
  });
}

/** Registros del día (para la pantalla de recepción). */
export async function todayLogs(ctx: ServiceContext, take = 30) {
  assertCan(ctx, "access.checkin");
  const start = startOfDayInTz(todayInTz(ctx.settings.timezone), ctx.settings.timezone);
  return ctx.db.accessLog.findMany({
    where: { checkInAt: { gte: start } },
    orderBy: { checkInAt: "desc" },
    take,
    include: { member: { select: { id: true, firstName: true, lastName: true, photoId: true, number: true } } },
  });
}

export { occupancy as currentOccupancy };
