import { sign, safeEqual } from "@/server/secret";

/**
 * QR DINÁMICO DEL PORTAL (N14, confirmada)
 *
 * El código cambia cada 30 segundos: `FYT2:<idSocio>.<ventana>.<firma>`, donde la ventana es el número de
 * período de 30 s desde 1970 y la firma es un HMAC del servidor que además incluye el `qrToken` del socio
 * (regenerar el token invalida todo lo anterior). No contiene datos personales.
 *
 * Recepción acepta la ventana actual y la anterior (margen para relojes desfasados y el tiempo de escaneo),
 * rechaza códigos vencidos, alterados o ya usados (cada ventana se acepta una sola vez por socio: `Member.lastQrWindow`).
 * Resultado: una captura de pantalla deja de servir en menos de un minuto, y no sirve dos veces.
 */
export const QR_WINDOW_SECONDS = 30;
export const DYNAMIC_QR_PREFIX = "FYT2:";

export function qrWindowAt(ms: number): number {
  return Math.floor(ms / 1000 / QR_WINDOW_SECONDS);
}

function signature(memberId: string, qrToken: string, window: number) {
  return sign("qr", `${memberId}.${window}.${qrToken}`, 16);
}

export function dynamicQrCode(member: { id: string; qrToken: string }, window: number): string {
  return `${DYNAMIC_QR_PREFIX}${member.id}.${window}.${signature(member.id, member.qrToken, window)}`;
}

export type ParsedDynamicQr = { memberId: string; window: number; sig: string };

export function parseDynamicQr(raw: string): ParsedDynamicQr | null {
  const value = raw.trim();
  if (!value.startsWith(DYNAMIC_QR_PREFIX)) return null;
  const m = /^([a-z0-9]{10,40})\.(\d{1,12})\.([A-Za-z0-9_-]{16})$/.exec(value.slice(DYNAMIC_QR_PREFIX.length));
  if (!m) return null;
  return { memberId: m[1], window: Number(m[2]), sig: m[3] };
}

export type DynamicQrCheck = "OK" | "TAMPERED" | "EXPIRED" | "REUSED";

/** Verifica firma y vigencia (sin efectos). La anti-reutilización se confirma en la base al registrar el ingreso. */
export function checkDynamicQr(
  parsed: ParsedDynamicQr,
  member: { id: string; qrToken: string; lastQrWindow: number | null },
  nowMs = Date.now(),
): DynamicQrCheck {
  if (parsed.memberId !== member.id || !safeEqual(parsed.sig, signature(member.id, member.qrToken, parsed.window))) return "TAMPERED";
  const current = qrWindowAt(nowMs);
  // Se acepta la ventana actual, la anterior y (por relojes adelantados) la siguiente.
  if (parsed.window < current - 1 || parsed.window > current + 1) return "EXPIRED";
  if (member.lastQrWindow !== null && parsed.window <= member.lastQrWindow) return "REUSED";
  return "OK";
}
