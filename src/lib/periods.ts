import { addDays, addMonths, parseCalendarDate, startOfDayInTz, startOfMonth, todayInTz } from "./dates";

/** Períodos de filtro de informes (sección 25): semana, mes, trimestre, año o personalizado. */
export const PERIODS = [
  { key: "hoy", label: "Hoy" },
  { key: "semana", label: "Últimos 7 días" },
  { key: "mes", label: "Este mes" },
  { key: "mes-anterior", label: "Mes anterior" },
  { key: "trimestre", label: "Últimos 3 meses" },
  { key: "anio", label: "Este año" },
  { key: "rango", label: "Personalizado" },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"];

export type ResolvedPeriod = {
  key: PeriodKey;
  label: string;
  /** Fechas de calendario (inclusive). */
  fromDate: Date;
  toDate: Date;
  /** Instantes para filtrar timestamps: [start, end). */
  start: Date;
  end: Date;
};

export function resolvePeriod(raw: { periodo?: string; desde?: string; hasta?: string }, timeZone: string, fallback: PeriodKey = "mes"): ResolvedPeriod {
  const today = todayInTz(timeZone);
  const key = (PERIODS.find((p) => p.key === raw.periodo)?.key ?? fallback) as PeriodKey;
  let fromDate: Date;
  let toDate = today;
  switch (key) {
    case "hoy":
      fromDate = today;
      break;
    case "semana":
      fromDate = addDays(today, -6);
      break;
    case "mes":
      fromDate = startOfMonth(today);
      break;
    case "mes-anterior":
      fromDate = startOfMonth(addMonths(startOfMonth(today), -1));
      toDate = addDays(startOfMonth(today), -1);
      break;
    case "trimestre":
      fromDate = addMonths(today, -3);
      break;
    case "anio":
      fromDate = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
      break;
    case "rango": {
      fromDate = parseCalendarDate(raw.desde) ?? startOfMonth(today);
      toDate = parseCalendarDate(raw.hasta) ?? today;
      if (toDate < fromDate) [fromDate, toDate] = [toDate, fromDate];
      break;
    }
  }
  return {
    key,
    label: PERIODS.find((p) => p.key === key)!.label,
    fromDate,
    toDate,
    start: startOfDayInTz(fromDate, timeZone),
    end: startOfDayInTz(addDays(toDate, 1), timeZone),
  };
}
