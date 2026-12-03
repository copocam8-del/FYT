import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";

const BCRYPT_ROUNDS = 12;

export const PASSWORD_MIN_LENGTH = 8;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Token aleatorio seguro (URL-safe). Por defecto 32 bytes = 256 bits. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Los tokens se guardan hasheados: si se filtra la base, no sirven para entrar. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Token del QR personal del socio: opaco, no revela datos. */
export function newQrToken(): string {
  return randomToken(18);
}
