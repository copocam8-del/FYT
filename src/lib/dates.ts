/**
 * Utilidades de fechas.
 *
 * Las "fechas de calendario" (vencimientos, inicio de membresía) se representan como Date a las 00:00 UTC
 * de ese día (así las guarda PostgreSQL en columnas DATE). "Hoy" depende de la zona horaria del gimnasio.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Parte de fecha (año, mes, día) de un instante en una zona horaria. */
function partsInTz(instant: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  });
  const parts = Object.fromEntries(fmt.formatToParts(instant).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: parts.weekday as string,
  };
}

/** Fecha de calendario (00:00 UTC) correspondiente a "hoy" en la zona del gimnasio. */
export function todayInTz(timeZone: string, now: Date = new Date()): Date {
  const p = partsInTz(now, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

/** Fecha de calendario de un instante en la zona del gimnasio. */
export function calendarDateInTz(instant: Date, timeZone: string): Date {
  return todayInTz(timeZone, instant);
}

/** Hora local (0-23) de un instante en la zona del gimnasio. */
export function hourInTz(instant: Date, timeZone: string): number {
  return partsInTz(instant, timeZone).hour;
}

/** Día de la semana local (0 = domingo) de un instante en la zona del gimnasio. */
export function weekdayInTz(instant: Date, timeZone: string): number {
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[partsInTz(instant, timeZone).weekday] ?? 0;
}

/** Diferencia (ms) entre la hora local de la zona y UTC en un instante dado. */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const p = partsInTz(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(instant.getTime() / 60_000) * 60_000;
}

/**
 * Instante UTC en que empieza (00:00 local) una fecha de calendario en la zona del gimnasio.
 * Sirve para filtrar timestamps (pagos, accesos) por día local.
 */
export function startOfDayInTz(calendarDate: Date, timeZone: string): Date {
  const first = new Date(calendarDate.getTime() - tzOffsetMs(calendarDate, timeZone));
  // Segunda pasada por si el desfase cambia ese día (horario de verano).
  return new Date(calendarDate.getTime() - tzOffsetMs(first, timeZone));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const d = date.getUTCDate();
  const result = new Date(Date.UTC(y, m, 1));
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(d, lastDay));
  return result;
}

/** Diferencia en días entre dos fechas de calendario (b − a). */
export function diffDays(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** Parsea "YYYY-MM-DD" como fecha de calendario. Devuelve null si es inválida. */
export function parseCalendarDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3]) ? null : d;
}

/** Formatea una fecha de calendario como "YYYY-MM-DD" (para inputs). */
export function toInputDate(date: Date | null | undefined): string {
  if (!date) return "";
  return date.toISOString().slice(0, 10);
}

const dateFmt = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

/** Formatea una fecha de calendario (DATE) como dd/mm/aaaa. */
export function formatDate(date: Date | null | undefined): string {
  return date ? dateFmt.format(date) : "—";
}

/** Formatea un instante en la zona del gimnasio. */
export function formatDateTime(instant: Date | null | undefined, timeZone: string): string {
  if (!instant) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(instant);
}

export function formatTime(instant: Date | null | undefined, timeZone: string): string {
  if (!instant) return "—";
  return new Intl.DateTimeFormat("es-AR", { timeZone, hour: "2-digit", minute: "2-digit" }).format(instant);
}

/** Edad en años a una fecha dada. */
export function ageOn(birthDate: Date, on: Date): number {
  let age = on.getUTCFullYear() - birthDate.getUTCFullYear();
  const m = on.getUTCMonth() - birthDate.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < birthDate.getUTCDate())) age--;
  return age;
}

export function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

/** Convierte "YYYY-MM-DDTHH:mm" (input datetime-local) en la zona del gimnasio a un instante UTC. */
export function parseLocalDateTime(value: string, timeZone: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return null;
  const day = parseCalendarDate(m[1]);
  if (!day) return null;
  const h = Number(m[2]);
  const min = Number(m[3]);
  if (h > 23 || min > 59) return null;
  return new Date(startOfDayInTz(day, timeZone).getTime() + (h * 60 + min) * 60_000);
}

/** Formatea un instante como "YYYY-MM-DDTHH:mm" en la zona del gimnasio (para inputs datetime-local). */
export function toInputDateTime(instant: Date, timeZone: string): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(instant)
    .reduce<Record<string, string>>((acc, x) => ({ ...acc, [x.type]: x.value }), {});
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Instante de hace N días (para filtros "últimos N días"). */
export function instantDaysAgo(days: number, from: Date = new Date()): Date {
  return new Date(from.getTime() - days * DAY_MS);
}
