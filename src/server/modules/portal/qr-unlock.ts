import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { rawDb } from "@/server/db/raw";
import type { MemberContext } from "@/server/context";
import { AppError } from "@/server/errors";
import { safeEqual, sign } from "@/server/secret";
import { verifyPassword } from "@/server/auth/crypto";
import { isRateLimited } from "@/server/auth/service";
import { appUrl } from "@/server/email";
import { brand } from "@/config/brand";
import { dynamicQrCode, qrWindowAt, QR_WINDOW_SECONDS } from "@/server/modules/access/dynamic-qr";

/**
 * DESBLOQUEO DEL QR DEL PORTAL (N14, confirmada)
 *
 * Antes de mostrar el QR dinámico, el socio confirma que es él con huella / Face ID (llave de acceso WebAuthn
 * del celular) o, si el dispositivo no lo soporta, con su contraseña. Eso devuelve un "pase de desbloqueo"
 * firmado, atado a la sesión y al socio, que la app guarda SOLO en memoria: mientras la pantalla siga abierta
 * no se vuelve a pedir la huella; al cerrar la app hay que volver a confirmarlo.
 * El gimnasio puede desactivar el requisito (TenantSettings.qrBiometricRequired).
 */
const UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const CODES_AHEAD = 3;

type Who = { sessionId: string; member: MemberContext };

// ───────────── Pase de desbloqueo ─────────────

export function issueUnlockToken(sessionId: string, memberId: string, nowMs = Date.now()): string {
  const exp = nowMs + UNLOCK_TTL_MS;
  return `${exp}.${sign("qr-unlock", `${sessionId}.${memberId}.${exp}`)}`;
}

export function verifyUnlockToken(token: string | null | undefined, sessionId: string, memberId: string, nowMs = Date.now()): boolean {
  const m = /^(\d{10,16})\.([A-Za-z0-9_-]{22})$/.exec(token ?? "");
  if (!m) return false;
  const exp = Number(m[1]);
  if (exp <= nowMs) return false;
  return safeEqual(m[2], sign("qr-unlock", `${sessionId}.${memberId}.${exp}`));
}

// ───────────── Códigos ─────────────

export type QrCodesResult =
  | { status: "locked" }
  | { status: "ok"; serverNow: number; windowSeconds: number; codes: { window: number; code: string }[] };

/** Códigos del QR dinámico: el actual y los próximos (la app los cambia sola, sin recargar). */
export async function getQrCodes({ sessionId, member }: Who, unlockToken: string | null, nowMs = Date.now()): Promise<QrCodesResult> {
  if (member.settings.qrBiometricRequired && !verifyUnlockToken(unlockToken, sessionId, member.memberId, nowMs)) {
    return { status: "locked" };
  }
  const row = await member.db.member.findUnique({ where: { id: member.memberId }, select: { id: true, qrToken: true, status: true } });
  if (!row || row.status !== "ACTIVE") return { status: "locked" };
  const current = qrWindowAt(nowMs);
  const codes = Array.from({ length: CODES_AHEAD }, (_, i) => ({ window: current + i, code: dynamicQrCode(row, current + i) }));
  return { status: "ok", serverNow: nowMs, windowSeconds: QR_WINDOW_SECONDS, codes };
}

// ───────────── Contraseña (alternativa) ─────────────

export async function unlockWithPassword({ sessionId, member }: Who, password: string): Promise<string> {
  const key = `qr-unlock:${member.userId}`;
  if (await isRateLimited([key])) throw new AppError("Demasiados intentos. Esperá 15 minutos.", "RATE_LIMITED");
  const user = await rawDb.user.findUnique({ where: { id: member.userId } });
  const ok = !!user?.passwordHash && (await verifyPassword(password, user.passwordHash));
  await rawDb.loginAttempt.create({ data: { key, success: ok } });
  if (!ok) throw new AppError("Contraseña incorrecta.", "INVALID_CREDENTIALS");
  return issueUnlockToken(sessionId, member.memberId);
}

// ───────────── Huella / Face ID (WebAuthn) ─────────────

/** RP = el dominio de la app. En desarrollo se acepta también el origen real del pedido (puertos distintos, 127.0.0.1). */
function relyingParty(requestOrigin: string | null) {
  const configured = new URL(appUrl()).origin;
  const origin = process.env.NODE_ENV !== "production" && requestOrigin ? requestOrigin : configured;
  return { origin, rpID: new URL(origin).hostname };
}

async function saveChallenge(sessionId: string, challenge: string) {
  await rawDb.session.update({ where: { id: sessionId }, data: { webauthnChallenge: challenge, webauthnChallengeAt: new Date() } });
}

/** Lee y borra el desafío pendiente (cada desafío sirve una sola vez). */
async function takeChallenge(sessionId: string): Promise<string> {
  const s = await rawDb.session.findUnique({ where: { id: sessionId }, select: { webauthnChallenge: true, webauthnChallengeAt: true } });
  await rawDb.session.update({ where: { id: sessionId }, data: { webauthnChallenge: null, webauthnChallengeAt: null } });
  if (!s?.webauthnChallenge || !s.webauthnChallengeAt || Date.now() - s.webauthnChallengeAt.getTime() > CHALLENGE_TTL_MS) {
    throw new AppError("La verificación venció. Intentá de nuevo.");
  }
  return s.webauthnChallenge;
}

export function countPasskeys(userId: string) {
  return rawDb.webAuthnCredential.count({ where: { userId } });
}

export async function hasPasskey(userId: string) {
  return (await countPasskeys(userId)) > 0;
}

export async function passkeyRegistrationOptions({ sessionId, member }: Who, requestOrigin: string | null) {
  const user = await rawDb.user.findUniqueOrThrow({ where: { id: member.userId }, include: { passkeys: true } });
  const { rpID } = relyingParty(requestOrigin);
  const options = await generateRegistrationOptions({
    rpName: brand.name,
    rpID,
    userName: user.email,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: user.passkeys.map((p) => ({ id: p.credentialId, transports: p.transports })),
    // Huella / Face ID del propio celular, con verificación de la persona.
    authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
  });
  await saveChallenge(sessionId, options.challenge);
  return options;
}

export async function passkeyRegister(who: Who, response: RegistrationResponseJSON, requestOrigin: string | null, deviceName: string | null) {
  const expectedChallenge = await takeChallenge(who.sessionId);
  const { origin, rpID } = relyingParty(requestOrigin);
  const result = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null);
  if (!result?.verified || !result.registrationInfo) throw new AppError("No se pudo registrar la huella. Intentá de nuevo.");
  const { credential } = result.registrationInfo;
  await rawDb.webAuthnCredential.upsert({
    where: { credentialId: credential.id },
    create: {
      userId: who.member.userId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceName: deviceName?.slice(0, 120) ?? null,
      lastUsedAt: new Date(),
    },
    update: {},
  });
  return issueUnlockToken(who.sessionId, who.member.memberId);
}

export async function passkeyAuthenticationOptions({ sessionId, member }: Who, requestOrigin: string | null) {
  const passkeys = await rawDb.webAuthnCredential.findMany({ where: { userId: member.userId } });
  if (!passkeys.length) throw new AppError("Todavía no registraste tu huella en este dispositivo.", "NO_PASSKEY");
  const { rpID } = relyingParty(requestOrigin);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: passkeys.map((p) => ({ id: p.credentialId, transports: p.transports as never })),
  });
  await saveChallenge(sessionId, options.challenge);
  return options;
}

export async function passkeyAuthenticate(who: Who, response: AuthenticationResponseJSON, requestOrigin: string | null) {
  const expectedChallenge = await takeChallenge(who.sessionId);
  // Solo llaves de ESTE usuario: la huella de otra persona no desbloquea este QR.
  const passkey = await rawDb.webAuthnCredential.findFirst({ where: { credentialId: response.id, userId: who.member.userId } });
  if (!passkey) throw new AppError("Esta huella no está registrada para tu cuenta.", "NO_PASSKEY");
  const { origin, rpID } = relyingParty(requestOrigin);
  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
    credential: { id: passkey.credentialId, publicKey: new Uint8Array(passkey.publicKey), counter: passkey.counter, transports: passkey.transports as never },
  }).catch(() => null);
  if (!result?.verified) throw new AppError("No se pudo verificar la huella.");
  await rawDb.webAuthnCredential.update({ where: { id: passkey.id }, data: { counter: result.authenticationInfo.newCounter, lastUsedAt: new Date() } });
  return issueUnlockToken(who.sessionId, who.member.memberId);
}

export async function removePasskeys(userId: string) {
  return (await rawDb.webAuthnCredential.deleteMany({ where: { userId } })).count;
}
