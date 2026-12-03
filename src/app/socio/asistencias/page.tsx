import type { Metadata } from "next";
import { requireMember } from "@/server/auth/guards";
import { getPortalVisits } from "@/server/modules/portal/service";
import { PortalCard, PortalEmpty, PortalTitle } from "@/components/portal/section";
import { addDays, calendarDateInTz, formatTime, todayInTz, toInputDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Mis visitas" };

const MONTH = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", timeZone: "UTC" });

export default async function MemberVisitsPage() {
  const ctx = await requireMember();
  const tz = ctx.settings.timezone;
  const visits = await getPortalVisits(ctx, 120);
  const today = todayInTz(tz);
  const last30 = toInputDate(addDays(today, -29));
  const days30 = new Set(visits.map((v) => toInputDate(calendarDateInTz(v.checkInAt, tz))).filter((d) => d >= last30));

  const byMonth = new Map<string, typeof visits>();
  for (const v of visits) {
    const key = MONTH.format(calendarDateInTz(v.checkInAt, tz));
    byMonth.set(key, [...(byMonth.get(key) ?? []), v]);
  }

  return (
    <>
      <PortalTitle title="Mis visitas" />
      <section className="mb-4 rounded-2xl bg-ink p-4 text-white">
        <p className="text-sm text-zinc-400">Últimos 30 días</p>
        <p className="font-display text-3xl font-bold">
          {days30.size} <span className="text-base font-medium text-zinc-400">{days30.size === 1 ? "día" : "días"} entrenados</span>
        </p>
        <div className="mt-3 grid grid-cols-10 gap-1" aria-hidden>
          {Array.from({ length: 30 }, (_, i) => {
            const d = toInputDate(addDays(today, i - 29));
            return <span key={d} className={`h-3 rounded-sm ${days30.has(d) ? "bg-accent" : "bg-white/10"}`} />;
          })}
        </div>
      </section>
      {visits.length === 0 ? (
        <PortalCard>
          <PortalEmpty text="Todavía no registraste ingresos." />
        </PortalCard>
      ) : (
        [...byMonth.entries()].map(([month, list]) => (
          <PortalCard key={month} title={`${month} · ${list.length}`} className="mb-3">
            <ul className="divide-y divide-zinc-100">
              {list.map((v) => (
                <li key={v.id} className="flex justify-between px-4 py-2.5 text-sm">
                  <span className="capitalize">{DAY.format(calendarDateInTz(v.checkInAt, tz))}</span>
                  <span className="tabular text-zinc-600">
                    {formatTime(v.checkInAt, tz)}
                    {v.checkOutAt && ` – ${formatTime(v.checkOutAt, tz)}`}
                  </span>
                </li>
              ))}
            </ul>
          </PortalCard>
        ))
      )}
    </>
  );
}
