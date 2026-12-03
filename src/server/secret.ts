import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Secreto del servidor para firmar códigos (QR dinámico, desbloqueo del QR).
 * En producción APP_SECRET es obligatorio; en desarrollo y tests hay uno fijo para que funcione sin configurar nada.
 */
function appSecret(): string {
  const value = process.env.APP_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Falta APP_SECRET (mínimo 32 caracteres) en la configuración del servidor.");
  }
  return "fyt-desarrollo-no-usar-en-produccion-0123456789";
}

export function sign(purpose: string, data: string, length = 22): string {
  return createHmac("sha256", appSecret()).update(`${purpose}\n${data}`).digest("base64url").slice(0, length);
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
