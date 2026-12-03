import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { assertCan, type ServiceContext } from "@/server/context";
import { audit, diff } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { newQrToken } from "@/server/auth/crypto";
import { createAuthToken, findOrCreateUser } from "@/server/auth/service";
import { appUrl, isEmailConfigured, sendEmail } from "@/server/email";
import { buildStorageKey, storage, validateImage } from "@/server/storage";
import { nextCounter } from "@/server/modules/counters";
import { addDays, parseCalendarDate, todayInTz } from "@/lib/dates";
import { rawDb } from "@/server/db/raw";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const memberInputSchema = z.object({
  firstName: z.string().trim().min(1, "Requerido").max(60),
  lastName: z.string().trim().min(1, "Requerido").max(60),
  dni: z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s-]/g, ""))
    .pipe(z.string().regex(/^[0-9A-Za-z]{5,15}$/, "DNI inválido")),
  birthDate: z
    .string()
    .optional()
    .transform((v, c) => {
      if (!v) return null;
      const d = parseCalendarDate(v);
      if (!d) c.addIssue({ code: "custom", message: "Fecha inválida" });
      return d;
    }),
  phone: optionalText(30),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.string().email("Email inválido").nullable()),
  address: optionalText(200),
  notes: optionalText(2000),
  joinedAt: z
    .string()
    .optional()
    .transform((v) => (v ? parseCalendarDate(v) : null)),
});

export type MemberInput = z.input<typeof memberInputSchema>;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export async function createMember(ctx: ServiceContext, input: MemberInput) {
  assertCan(ctx, "members.manage");
  const data = memberInputSchema.parse(input);
  const existing = await ctx.db.member.findFirst({ where: { dni: data.dni } });
  if (existing) {
    throw new ValidationError(
      existing.status === "INACTIVE"
        ? `Ya existe un socio con ese DNI (dado de baja: ${existing.firstName} ${existing.lastName}). Reactivalo desde su ficha.`
        : `Ya existe un socio con ese DNI: ${existing.firstName} ${existing.lastName}.`,
      { dni: ["DNI ya registrado"] },
    );
  }
  try {
    return await ctx.db.$transaction(async (tx) => {
      const number = await nextCounter(tx, ctx.tenantId, "member");
      const member = await tx.member.create({
        data: {
          tenantId: ctx.tenantId,
          number,
          firstName: data.firstName,
          lastName: data.lastName,
          dni: data.dni,
          birthDate: data.birthDate,
          phone: data.phone,
          email: data.email,
          address: data.address,
          notes: data.notes,
          joinedAt: data.joinedAt ?? todayInTz(ctx.settings.timezone),
          qrToken: newQrToken(),
        },
      });
      await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "member.create", entity: "Member", entityId: member.id, after: data, ip: ctx.ip });
      return member;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ValidationError("Ya existe un socio con ese DNI.", { dni: ["DNI ya registrado"] });
    throw error;
  }
}

export async function updateMember(ctx: ServiceContext, memberId: string, input: MemberInput) {
  assertCan(ctx, "members.manage");
  const data = memberInputSchema.parse(input);
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  const next = {
    firstName: data.firstName,
    lastName: data.lastName,
    dni: data.dni,
    birthDate: data.birthDate,
    phone: data.phone,
    email: data.email,
    address: data.address,
    notes: data.notes,
    ...(data.joinedAt ? { joinedAt: data.joinedAt } : {}),
  };
  const changes = diff(member as unknown as Record<string, unknown>, next);
  if (!changes.changed) return member;
  try {
    return await ctx.db.$transaction(async (tx) => {
      const updated = await tx.member.update({ where: { id: memberId }, data: next });
      await audit(tx, ctx.tenantId, {
        userId: ctx.userId,
        action: "member.update",
        entity: "Member",
        entityId: memberId,
        before: changes.before,
        after: changes.after,
        ip: ctx.ip,
      });
      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ValidationError("Ya existe otro socio con ese DNI.", { dni: ["DNI ya registrado"] });
    throw error;
  }
}

export async function deactivateMember(ctx: ServiceContext, memberId: string, reason: string) {
  assertCan(ctx, "members.manage");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  if (member.status === "INACTIVE") throw new AppError("El socio ya está dado de baja.");
  const cleanReason = reason.trim().slice(0, 500) || null;
  await ctx.db.$transaction(async (tx) => {
    await tx.member.update({ where: { id: memberId }, data: { status: "INACTIVE" } });
    await tx.memberStatusChange.create({
      data: { tenantId: ctx.tenantId, memberId, type: "DEACTIVATED", reason: cleanReason, createdById: ctx.userId },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "member.deactivate",
      entity: "Member",
      entityId: memberId,
      before: { status: "ACTIVE" },
      after: { status: "INACTIVE", reason: cleanReason },
      ip: ctx.ip,
    });
  });
}

export async function reactivateMember(ctx: ServiceContext, memberId: string, reason?: string) {
  assertCan(ctx, "members.manage");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  if (member.status === "ACTIVE") throw new AppError("El socio ya está activo.");
  await ctx.db.$transaction(async (tx) => {
    await tx.member.update({ where: { id: memberId }, data: { status: "ACTIVE" } });
    await tx.memberStatusChange.create({
      data: { tenantId: ctx.tenantId, memberId, type: "REACTIVATED", reason: reason?.trim() || null, createdById: ctx.userId },
    });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "member.reactivate",
      entity: "Member",
      entityId: memberId,
      before: { status: "INACTIVE" },
      after: { status: "ACTIVE" },
      ip: ctx.ip,
    });
  });
}

/** Guarda una nueva foto del socio. La anterior queda en el historial. */
export async function setMemberPhoto(ctx: ServiceContext, memberId: string, data: Buffer) {
  assertCan(ctx, "members.photo");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  const mimeType = validateImage(data);
  const storageKey = buildStorageKey(ctx.tenantId, "members", mimeType);
  await storage.put(storageKey, data);
  return ctx.db.$transaction(async (tx) => {
    const file = await tx.storedFile.create({
      data: { tenantId: ctx.tenantId, storageKey, mimeType, size: data.length, createdById: ctx.userId },
    });
    const photo = await tx.memberPhoto.create({
      data: { tenantId: ctx.tenantId, memberId, fileId: file.id, createdById: ctx.userId },
    });
    await tx.member.update({ where: { id: memberId }, data: { photoId: photo.id } });
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "member.photo",
      entity: "Member",
      entityId: memberId,
      before: { photoId: member.photoId },
      after: { photoId: photo.id },
      ip: ctx.ip,
    });
    return photo;
  });
}

/** Genera un QR nuevo (por ejemplo, si perdió la credencial). El anterior deja de funcionar. */
export async function regenerateQr(ctx: ServiceContext, memberId: string) {
  assertCan(ctx, "members.manage");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  await ctx.db.$transaction(async (tx) => {
    await tx.member.update({ where: { id: memberId }, data: { qrToken: newQrToken() } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "member.qr_regenerate", entity: "Member", entityId: memberId, ip: ctx.ip });
  });
}

/**
 * Invita al socio a su portal: crea (o reutiliza) su usuario y le envía un link para definir su contraseña.
 * Devuelve el link (para mostrarlo si todavía no hay proveedor de email configurado).
 */
export async function inviteMemberToPortal(ctx: ServiceContext, memberId: string) {
  assertCan(ctx, "members.portal");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  if (member.status !== "ACTIVE") throw new AppError("No se puede invitar a un socio dado de baja.");
  if (!member.email) throw new ValidationError("El socio no tiene email cargado.", { email: ["Requerido para invitar"] });

  // Si el socio ya tenía un usuario asociado con otro email, se usa el email actual de la ficha.
  const user = await findOrCreateUser(member.email, `${member.firstName} ${member.lastName}`);
  const otherMember = await ctx.db.member.findFirst({ where: { userId: user.id, id: { not: memberId } } });
  if (otherMember) throw new AppError("Ese email ya está asociado a otro socio de este gimnasio.");

  await ctx.db.$transaction(async (tx) => {
    await tx.member.update({
      where: { id: memberId },
      data: { userId: user.id, portalStatus: user.passwordHash ? "ACTIVE" : "INVITED" },
    });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "member.invite", entity: "Member", entityId: memberId, after: { email: member.email }, ip: ctx.ip });
  });

  if (user.passwordHash) {
    // Ya tiene cuenta (por ejemplo, de otro gimnasio): solo se le avisa.
    await sendEmail({
      to: user.email,
      subject: `${ctx.tenantName}: ya podés usar tu portal de socio`,
      text: `Hola ${member.firstName}, ${ctx.tenantName} te habilitó el portal de socio. Ingresá con tu email y contraseña en ${appUrl("/login")}`,
    });
    return { link: appUrl("/login"), alreadyHadAccount: true, emailSent: isEmailConfigured() };
  }

  const token = await createAuthToken(user.id, "INVITE");
  const link = appUrl(`/activar/${token}`);
  await sendEmail({
    to: user.email,
    subject: `Bienvenido/a a ${ctx.tenantName}: activá tu portal de socio`,
    text: `Hola ${member.firstName},\n\n${ctx.tenantName} te invitó a su portal de socio, donde vas a ver tu membresía, pagos, rutina y tu QR de ingreso.\n\nActivá tu cuenta acá (vence en 7 días):\n${link}`,
  });
  return { link, alreadyHadAccount: false, emailSent: isEmailConfigured() };
}

// ─────────────────────────────────────────────────────────────
// Consultas
// ─────────────────────────────────────────────────────────────

export type MemberListFilter = "all" | "active" | "inactive" | "debt" | "expiring" | "expired" | "no-membership" | "new";

export type MemberListQuery = {
  q?: string;
  filter?: MemberListFilter;
  page?: number;
  pageSize?: number;
};

/** Construye el filtro de socios. Los filtros "deuda", "vence" y "vencido" se calculan desde cargos y membresías. */
export function memberWhere(ctx: Pick<ServiceContext, "settings">, query: MemberListQuery): Prisma.MemberWhereInput {
  const today = todayInTz(ctx.settings.timezone);
  const and: Prisma.MemberWhereInput[] = [];
  const q = query.q?.trim();
  if (q) {
    const terms = q.split(/\s+/).slice(0, 4);
    for (const term of terms) {
      const digits = term.replace(/\D/g, "");
      and.push({
        OR: [
          { firstName: { contains: term, mode: "insensitive" } },
          { lastName: { contains: term, mode: "insensitive" } },
          ...(digits.length >= 3 ? [{ dni: { contains: digits } }] : []),
          ...(/^\d+$/.test(term) ? [{ number: Number(term) }] : []),
          { email: { contains: term, mode: "insensitive" } },
        ],
      });
    }
  }
  const validMembership = { status: "ACTIVE" as const };
  switch (query.filter ?? "active") {
    case "active":
      and.push({ status: "ACTIVE" });
      break;
    case "inactive":
      and.push({ status: "INACTIVE" });
      break;
    case "debt":
      and.push({
        status: "ACTIVE",
        charges: { some: { status: { in: ["PENDING", "PARTIAL"] }, dueDate: { lt: today } } },
      });
      break;
    case "expiring":
      and.push({
        status: "ACTIVE",
        memberships: {
          some: { ...validMembership, startDate: { lte: today }, endDate: { gte: today, lte: addDays(today, ctx.settings.dueSoonDays) } },
          none: { ...validMembership, endDate: { gt: addDays(today, ctx.settings.dueSoonDays) } },
        },
      });
      break;
    case "expired":
      and.push({
        status: "ACTIVE",
        memberships: { some: validMembership, none: { ...validMembership, endDate: { gte: today } } },
      });
      break;
    case "no-membership":
      and.push({ status: "ACTIVE", memberships: { none: validMembership } });
      break;
    case "new":
      and.push({ joinedAt: { gte: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)) } });
      break;
    case "all":
      break;
  }
  return and.length ? { AND: and } : {};
}

export async function listMembers(ctx: ServiceContext, query: MemberListQuery) {
  assertCan(ctx, "members.view");
  const pageSize = Math.min(query.pageSize ?? 25, 100);
  const page = Math.max(query.page ?? 1, 1);
  const where = memberWhere(ctx, query);
  const [total, rows] = await Promise.all([
    ctx.db.member.count({ where }),
    ctx.db.member.findMany({
      where,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        memberships: {
          where: { status: "ACTIVE" },
          orderBy: { endDate: "desc" },
          take: 3,
          include: { plan: { select: { name: true, debtAccessPolicy: true } }, freezes: true },
        },
        charges: { where: { status: { in: ["PENDING", "PARTIAL"] } }, select: { amount: true, paidAmount: true, dueDate: true } },
      },
    }),
  ]);
  return { total, page, pageSize, rows };
}

/** Busca socios para recepción (nombre, DNI o número). */
export async function searchMembers(ctx: ServiceContext, q: string, take = 8) {
  assertCan(ctx, "access.checkin");
  if (!q.trim()) return [];
  return ctx.db.member.findMany({
    where: memberWhere(ctx, { q, filter: "all" }),
    orderBy: [{ status: "asc" }, { lastName: "asc" }],
    take,
    select: { id: true, firstName: true, lastName: true, dni: true, number: true, photoId: true, status: true },
  });
}

export async function getMemberOrThrow(ctx: ServiceContext, memberId: string) {
  assertCan(ctx, "members.view");
  const member = await ctx.db.member.findUnique({ where: { id: memberId } });
  if (!member) throw new NotFoundError("Socio no encontrado.");
  return member;
}

/** Email del usuario del portal (lectura acotada de la tabla global User). */
export async function portalUserEmail(userId: string | null) {
  if (!userId) return null;
  const u = await rawDb.user.findUnique({ where: { id: userId }, select: { email: true, passwordHash: true } });
  return u ? { email: u.email, activated: !!u.passwordHash } : null;
}
