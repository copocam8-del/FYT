"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Gráficos del dashboard. Una sola serie por gráfico (sin leyenda: el título dice qué se ve).
 * Color de datos: celeste oscuro #0891B2 — el celeste flúor de la marca no tiene contraste suficiente sobre blanco.
 * Ejes y grilla recesivos; textos en tintas de texto; tooltip al pasar el mouse o tocar.
 */
const SERIES = "#0891B2";
const AXIS = "#71717a";
const GRID = "#e4e4e7";

type Point = { label: string; value: number };

function TooltipBox({ active, payload, label, format }: { active?: boolean; payload?: { value: number }[]; label?: string; format: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="text-zinc-500">{label}</p>
      <p className="tabular text-sm font-semibold text-zinc-900">{format(payload[0].value)}</p>
    </div>
  );
}

function DataTable({ data, format, labelHeader, valueHeader }: { data: Point[]; format: (v: number) => string; labelHeader: string; valueHeader: string }) {
  return (
    <details className="mt-2 text-xs text-zinc-500">
      <summary className="cursor-pointer select-none">Ver como tabla</summary>
      <table className="mt-2 w-full">
        <thead>
          <tr className="text-left">
            <th className="py-1 font-medium">{labelHeader}</th>
            <th className="py-1 text-right font-medium">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label} className="border-t border-zinc-100">
              <td className="py-1">{d.label}</td>
              <td className="tabular py-1 text-right text-zinc-800">{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const fmtMoney = (currency: string) => (v: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);
const fmtCompactMoney = (v: number) => (v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`);
const fmtCount = (v: number) => new Intl.NumberFormat("es-AR").format(v);

export function RevenueChart({ data, currency }: { data: Point[]; currency: string }) {
  const format = fmtMoney(currency);
  return (
    <>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={44} tickFormatter={fmtCompactMoney} />
            <Tooltip cursor={{ fill: "rgba(8,145,178,0.08)" }} content={<TooltipBox format={format} />} />
            <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable data={data} format={format} labelHeader="Día" valueHeader="Recaudación" />
    </>
  );
}

export function AttendanceChart({ data }: { data: Point[] }) {
  return (
    <>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={18} />
            <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
            <Tooltip cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} content={<TooltipBox format={(v) => `${fmtCount(v)} ingresos`} />} />
            <Line type="monotone" dataKey="value" stroke={SERIES} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable data={data} format={fmtCount} labelHeader="Día" valueHeader="Ingresos" />
    </>
  );
}

export function HoursChart({ data }: { data: Point[] }) {
  return (
    <>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval={2} />
            <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={32} allowDecimals={false} />
            <Tooltip cursor={{ fill: "rgba(8,145,178,0.08)" }} content={<TooltipBox format={(v) => `${fmtCount(v)} ingresos`} />} />
            <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable data={data} format={fmtCount} labelHeader="Hora" valueHeader="Ingresos (30 días)" />
    </>
  );
}
