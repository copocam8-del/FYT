import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import type { ModuleKey } from "@/generated/prisma/enums";
import { loadMemberContext, loadStaffContext, type MemberContext, type ServiceContext } from "@/server/context";
import { rawDb } from "@/server/db/raw";
import { findSession, SESSION_COOKIE, type SessionRecord } from "./session";
import type { Permission } from "./permissions";

/** IP del cliente (para auditoría y límite de intentos). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

/** Sesión actual (memorizada durante el request). */
export const getSession = cache(async (): Promise<SessionRecord | null> => {
  const store = await cookies();
  return findSession(store.get(SESSION_COOKIE)?.value);
});

const getStaffContext = cache(async (): Promise<ServiceContext | null> => {
  const session = await getSession();
  if (!session || session.context !== "STAFF" || !session.tenantId) return null;
  const ctx = await loadStaffContext(session.userId, session.tenantId);
  if (ctx) ctx.ip = await clientIp();
  return ctx;
});

const getMemberContext = cache(async (): Promise<MemberContext | null> => {
  const session = await getSession();
  if (!session || session.context !== "MEMBER" || !session.tenantId) return null;
  return loadMemberContext(session.userId, session.tenantId);
});

/**
 * Exige un empleado logueado en un gimnasio (y opcionalmente un permiso).
 * Usar en TODA página y server action del panel administrativo.
 */
export async function requireStaff(permission?: Permission): Promise<ServiceContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  const ctx = await getStaffContext();
  if (!ctx) redirect("/ingresar");
  if (permission && !ctx.permissions.has(permission)) forbidden();
  return ctx;
}

/** Igual que requireStaff, pero además exige que un módulo opcional esté activo (si no, 404). */
export async function requireStaffModule(module: ModuleKey, permission?: Permission): Promise<ServiceContext> {
  const ctx = await requireStaff(permission);
  if (!ctx.modules.has(module)) notFound();
  return ctx;
}

/** Exige un socio logueado en el portal. */
export async function requireMember(): Promise<MemberContext> {
  const session = await getSession();
  if (!session) redirect("/login");
  const ctx = await getMemberContext();
  if (!ctx) redirect("/ingresar");
  return ctx;
}

/** Exige el administrador central de la plataforma (dueño del software). */
export async function requirePlatformAdmin() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.context !== "PLATFORM") redirect("/ingresar");
  const user = await rawDb.user.findUnique({ where: { id: session.userId } });
  if (!user?.isPlatformAdmin || user.disabled) forbidden();
  return { userId: user.id, name: user.name, email: user.email };
}

/** Usuario logueado (sin importar el contexto). */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await rawDb.user.findUnique({ where: { id: session.userId } });
  if (!user) redirect("/login");
  return { session, user };
}
