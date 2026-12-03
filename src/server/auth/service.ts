import { z } from "zod";
import { rawDb } from "@/server/db/raw";
import { AppError, ValidationError } from "@/server/errors";
import { hashPassword, hashToken, PASSWORD_MIN_LENGTH, randomToken, verifyPassword } from "./crypto";
import { revokeUserSessions } from "./session";

const MAX_FAILED_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 2 * 60 * 60 * 1000;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email inválido"),
  password: z.string().min(1, "Ingresá tu contraseña"),
});

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Mínimo ${PASSWORD_MIN_LENGTH} caracteres`)
  .max(200)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Usá letras y números");

export async function isRateLimited(keys: string[]): Promise<boolean> {
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MS);
  for (const key of keys) {
    const failures = await rawDb.loginAttempt.count({ where: { key, success: false, createdAt: { gte: since } } });
    if (failures >= MAX_FAILED_ATTEMPTS) return true;
  }
  return false;
}

/**
 * Verifica credenciales. Devuelve el usuario o lanza AppError con un mensaje genérico
 * (no revela si el email existe).
 */
export async function authenticate(input: { email: string; password: string }, ip?: string | null) {
  const { email, password } = loginSchema.parse(input);
  const keys = [`email:${email}`, ...(ip ? [`ip:${ip}`] : [])];
  if (await isRateLimited(keys)) {
    throw new AppError("Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo.", "RATE_LIMITED");
  }
  const user = await rawDb.user.findUnique({ where: { email } });
  const ok = !!user && !user.disabled && !!user.passwordHash && (await verifyPassword(password, user.passwordHash));
  await rawDb.loginAttempt.createMany({ data: keys.map((key) => ({ key, success: ok })) });
  if (!ok || !user) throw new AppError("Email o contraseña incorrectos.", "INVALID_CREDENTIALS");
  await rawDb.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return user;
}

/** Crea un token de invitación (o recuperación) y devuelve el token en claro para armar el link. */
export async function createAuthToken(userId: string, type: "INVITE" | "PASSWORD_RESET") {
  const token = randomToken();
  // Invalida tokens anteriores del mismo tipo.
  await rawDb.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await rawDb.authToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + (type === "INVITE" ? INVITE_TTL_MS : RESET_TTL_MS)),
    },
  });
  return token;
}

export async function findValidAuthToken(token: string) {
  const record = await rawDb.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!record || record.usedAt || record.expiresAt.getTime() < Date.now() || record.user.disabled) return null;
  return record;
}

/** Activa una cuenta (invitación) o cambia la contraseña (recuperación) con un token válido. */
export async function setPasswordWithToken(token: string, password: string, acceptTerms: boolean) {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0].message, { password: [parsed.error.issues[0].message] });
  const record = await findValidAuthToken(token);
  if (!record) throw new AppError("El enlace no es válido o ya venció. Pedí uno nuevo.", "INVALID_TOKEN");
  if (record.type === "INVITE" && !acceptTerms) {
    throw new ValidationError("Tenés que aceptar los términos y la política de privacidad.", { terms: ["Requerido"] });
  }
  const passwordHash = await hashPassword(parsed.data);
  await rawDb.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, ...(acceptTerms ? { termsAcceptedAt: new Date() } : {}) },
    });
    await tx.authToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    // El socio pasa a tener portal activo en todos los gimnasios donde estaba invitado.
    await tx.member.updateMany({ where: { userId: record.userId, portalStatus: "INVITED" }, data: { portalStatus: "ACTIVE" } });
  });
  await revokeUserSessions(record.userId);
  return record.user;
}

/** Cambio de contraseña con la actual (desde "Mi cuenta"). */
export async function changePassword(userId: string, current: string, next: string) {
  const user = await rawDb.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.passwordHash || !(await verifyPassword(current, user.passwordHash))) {
    throw new ValidationError("La contraseña actual no es correcta.", { current: ["Incorrecta"] });
  }
  const parsed = passwordSchema.safeParse(next);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0].message, { password: [parsed.error.issues[0].message] });
  await rawDb.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(parsed.data) } });
}

/**
 * Busca o crea la identidad global de una persona por email (para invitar socios o empleados).
 * Si ya existe, se reutiliza (la misma persona puede estar en varios gimnasios).
 */
export async function findOrCreateUser(email: string, name: string) {
  const normalized = email.trim().toLowerCase();
  const existing = await rawDb.user.findUnique({ where: { email: normalized } });
  if (existing) return existing;
  return rawDb.user.create({ data: { email: normalized, name } });
}
