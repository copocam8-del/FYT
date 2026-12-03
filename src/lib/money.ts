/**
 * Utilidades de dinero. En la base se usa DECIMAL(14,2); en la app se opera en CENTAVOS enteros
 * para evitar errores de redondeo de los números de punto flotante.
 */

type DecimalLike = { toString(): string } | number | string;

/** Convierte un monto (Decimal de Prisma, número o texto) a centavos enteros. */
export function toCents(value: DecimalLike | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(value.toString());
  if (!Number.isFinite(n)) throw new Error(`Monto inválido: ${String(value)}`);
  return Math.round(n * 100);
}

/** Convierte centavos a un string decimal apto para Prisma ("1234.50"). */
export function centsToDecimalString(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function toNumber(value: DecimalLike | null | undefined): number {
  return toCents(value) / 100;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Formatea un monto: $ 35.000 (sin decimales si son ,00). */
export function formatMoney(value: DecimalLike | null | undefined, currency = "ARS"): string {
  const cents = toCents(value);
  const hasDecimals = cents % 100 !== 0;
  const key = `${currency}-${hasDecimals}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    });
    formatters.set(key, fmt);
  }
  return fmt.format(cents / 100);
}

/**
 * Parsea un monto escrito por un usuario argentino: "35.000", "35000", "35.000,50", "35000.5".
 * Devuelve centavos o null si es inválido.
 */
export function parseMoneyInput(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim().replace(/\$|\s/g, "");
  if (!s) return null;
  const hasComma = s.includes(",");
  const dots = (s.match(/\./g) ?? []).length;
  if (hasComma) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (dots > 1 || /\.\d{3}$/.test(s)) {
    // "35.000" o "1.250.000": puntos como separador de miles
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
