import type { SessionContext } from "@/generated/prisma/enums";
import { rawDb } from "@/server/db/raw";
import { hashToken, randomToken } from "./crypto";

export const SESSION_COOKIE = "fyt_session";

const DAY = 24 * 60 * 60 * 1000;
const SESSION_TTL: Record<SessionContext | "NONE", number> = {
  STAFF: 14 * DAY,
  MEMBER: 60 * DAY,
  PLATFORM: 1 * DAY,
  NONE: 1 * DAY,
};
/** Para no escribir en la base en cada request, la expiración se extiende como mucho una vez por hora. */
const TOUCH_INTERVAL = 60 * 60 * 1000;

export type SessionRecord = {
  id: string;
  userId: string;
  context: SessionContext | null;
  tenantId: string | null;
  expiresAt: Date;
};

export async function createSession(
  userId: string,
  opts: { context?: SessionContext | null; tenantId?: string | null; ip?: string | null; userAgent?: string | null } = {},
) {
  const token = randomToken();
  const ttl = SESSION_TTL[opts.context ?? "NONE"];
  const session = await rawDb.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      context: opts.context ?? null,
      tenantId: opts.tenantId ?? null,
      expiresAt: new Date(Date.now() + ttl),
      ip: opts.ip ?? null,
      userAgent: opts.userAgent?.slice(0, 300) ?? null,
    },
  });
  return { token, session };
}

/** Busca una sesión vigente por su token (el de la cookie). */
export async function findSession(token: string | undefined | null): Promise<SessionRecord | null> {
  if (!token) return null;
  const session = await rawDb.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { disabled: true } } },
  });
  if (!session || session.user.disabled) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now) {
    await rawDb.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL) {
    const ttl = SESSION_TTL[session.context ?? "NONE"];
    await rawDb.session.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date(now), expiresAt: new Date(now + ttl) },
    });
  }
  return {
    id: session.id,
    userId: session.userId,
    context: session.context,
    tenantId: session.tenantId,
    expiresAt: session.expiresAt,
  };
}

/** Cambia el contexto activo de la sesión (al elegir gimnasio o portal). */
export async function setSessionContext(sessionId: string, context: SessionContext, tenantId: string | null) {
  await rawDb.session.update({
    where: { id: sessionId },
    data: { context, tenantId, expiresAt: new Date(Date.now() + SESSION_TTL[context]) },
  });
}

export async function deleteSession(token: string | undefined | null) {
  if (!token) return;
  await rawDb.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Cierra todas las sesiones de un usuario (cambio de contraseña, baja). */
export async function revokeUserSessions(userId: string) {
  await rawDb.session.deleteMany({ where: { userId } });
}

export type AccessOption =
  | { kind: "PLATFORM"; label: string }
  | { kind: "STAFF"; tenantId: string; label: string; detail: string }
  | { kind: "MEMBER"; tenantId: string; label: string; detail: string };

/** Lista todos los accesos que tiene un usuario: plataforma, gimnasios como personal, portales como socio. */
export async function listAccessOptions(userId: string): Promise<AccessOption[]> {
  const user = await rawDb.user.findUnique({
    where: { id: userId },
    include: {
      employees: {
        where: { active: true, roleId: { not: null }, tenant: { status: "ACTIVE" } },
        include: { role: true, tenant: { include: { settings: true } } },
      },
      members: {
        where: { status: "ACTIVE", tenant: { status: "ACTIVE" } },
        include: { tenant: { include: { settings: true } } },
      },
    },
  });
  if (!user || user.disabled) return [];
  const options: AccessOption[] = [];
  if (user.isPlatformAdmin) options.push({ kind: "PLATFORM", label: "Administración de la plataforma" });
  for (const e of user.employees) {
    options.push({
      kind: "STAFF",
      tenantId: e.tenantId,
      label: e.tenant.settings?.displayName || e.tenant.name,
      detail: `Panel · ${e.role?.name ?? ""}`,
    });
  }
  for (const m of user.members) {
    options.push({
      kind: "MEMBER",
      tenantId: m.tenantId,
      label: m.tenant.settings?.displayName || m.tenant.name,
      detail: "Mi portal de socio",
    });
  }
  return options;
}
