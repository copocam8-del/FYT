import { PERIODS, type ResolvedPeriod } from "@/lib/periods";
import { toInputDate } from "@/lib/dates";

/** Filtro de período (formulario GET): se usa en cobros, gastos, asistencias e informes. */
export function PeriodFilter({ action, period, extra }: { action: string; period: ResolvedPeriod; extra?: React.ReactNode }) {
  return (
    <form action={action} className="mb-4 flex flex-wrap items-end gap-2">
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">Período</span>
        <select name="periodo" defaultValue={period.key} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm">
          {PERIODS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">Desde</span>
        <input type="date" name="desde" defaultValue={toInputDate(period.fromDate)} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm" />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-zinc-500">Hasta</span>
        <input type="date" name="hasta" defaultValue={toInputDate(period.toDate)} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm" />
      </label>
      {extra}
      <button className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white">Aplicar</button>
      <p className="w-full text-xs text-zinc-500">Si cambiás las fechas, elegí “Personalizado”.</p>
    </form>
  );
}
