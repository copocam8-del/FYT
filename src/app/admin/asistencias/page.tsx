import type { Metadata } from "next";
import Link from "next/link";
import { Prisma } from "@/generated/prisma/client";
import { requireStaff } from "@/server/auth/guards";
import { resolvePeriod } from "@/lib/periods";
import { PageHeader } from "@/components/ui/page-header";
import { PeriodFilter } from "@/components/ui/period-filter";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/ui/stat";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { HoursChart } from "@/components/charts/charts";
import { hourlyDistribution } from "@/server/modules/dashboard/service";
import { calendarDateInTz, diffDays, formatDate, formatDateTime, formatTime, instantDaysAgo, todayInTz } from "@/lib/dates";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Asistencias" };

const RESULT = { ALLOWED: { label: "Permitido", tone: "green" }, WARNED: { label: "Con aviso", tone: "yellow" }, DENIED: { label: "Denegado", tone: "red" } } as const;
const PAGE_SIZE = 50;

export default async function AttendancePage({ searchParams }: PageProps<"/admin/asistencias">) {
  const ctx = await requireStaff("members.view");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const tz = ctx.settings.timezone;
  const view = sp.vista === "inactivos" ? "inactivos" : sp.vista === "ranking" ? "ranking" : "registro";
  const tabs = [
    { key: "registro", label: "Registro de ingresos" },
    { key: "ranking", label: "Más frecuentes" },
    { key: "inactivos", label: `Sin venir (${ctx.settings.inactivityDays}+ días)` },
  ];

  return (
    <>
      <PageHeader title="Asistencias" description="Los intentos denegados también quedan registrados." />
      <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/asistencias?vista=${t.key}`}
            className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", view === t.key ? "border-zinc-900 text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800")}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {view === "registro" && <LogView ctx={ctx} sp={sp} tz={tz} />}
      {view === "ranking" && <RankingView ctx={ctx} sp={sp} />}
      {view === "inactivos" && <InactiveView ctx={ctx} tz={tz} />}
    </>
  );
}

type Ctx = Awaited<ReturnType<typeof requireStaff>>;

async function LogView({ ctx, sp, tz }: { ctx: Ctx; sp: Record<string, string | undefined>; tz: string }) {
  const period = resolvePeriod(sp, tz, "hoy");
  const page = Number(sp.pagina) || 1;
  const onlyDenied = sp.resultado === "DENIED";
  const where = { checkInAt: { gte: period.start, lt: period.end }, ...(onlyDenied ? { result: "DENIED" as const } : {}) };
  const [logs, total, valid, denied, hours] = await Promise.all([
    ctx.db.accessLog.findMany({ where, orderBy: { checkInAt: "desc" }, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE, include: { member: { select: { id: true, firstName: true, lastName: true, number: true } } } }),
    ctx.db.accessLog.count({ where }),
    ctx.db.accessLog.count({ where: { checkInAt: { gte: period.start, lt: period.end }, result: { not: "DENIED" } } }),
    ctx.db.accessLog.count({ where: { checkInAt: { gte: period.start, lt: period.end }, result: "DENIED" } }),
    hourlyDistribution(ctx, period.start),
  ]);
  const days = diffDays(period.toDate, period.fromDate) + 1;
  const qs = new URLSearchParams(Object.entries({ vista: "registro", periodo: period.key, desde: sp.desde, hasta: sp.hasta, resultado: sp.resultado }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PeriodFilter
        action="/admin/asistencias"
        period={period}
        extra={
          <>
            <input type="hidden" name="vista" value="registro" />
            <label className="text-sm">
              <span className="mb-1 block text-xs font-medium text-zinc-500">Resultado</span>
              <select name="resultado" defaultValue={sp.resultado ?? ""} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm">
                <option value="">Todos</option>
                <option value="DENIED">Solo denegados</option>
              </select>
            </label>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Ingresos" value={valid} hint={`${formatDate(period.fromDate)} al ${formatDate(period.toDate)}`} />
        <Stat label="Promedio diario" value={(valid / days).toLocaleString("es-AR", { maximumFractionDigits: 1 })} />
        <Stat label="Denegados" value={denied} tone={denied ? "warning" : undefined} />
      </div>
      {days > 1 && (
        <Card className="mb-4">
          <CardHeader title="Ingresos por hora" description="Desde el inicio del período" />
          <CardBody>
            <HoursChart data={hours.filter((h) => h.hour >= 6 && h.hour <= 23).map((h) => ({ label: `${h.hour}h`, value: h.value }))} />
          </CardBody>
        </Card>
      )}
      <Card>
        {logs.length === 0 ? (
          <EmptyState title="No hay ingresos en este período" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Fecha y hora</Th>
                  <Th>Socio</Th>
                  <Th>Resultado</Th>
                  <Th>Salida</Th>
                  <Th>Detalle</Th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <Tr key={l.id}>
                    <Td label="Fecha" className="tabular">{formatDateTime(l.checkInAt, tz)}</Td>
                    <Td main>
                      <Link href={`/admin/socios/${l.member.id}?tab=asistencias`} className="hover:underline">
                        {l.member.lastName}, {l.member.firstName}
                      </Link>
                    </Td>
                    <Td label="Resultado">
                      <Badge tone={RESULT[l.result].tone}>{RESULT[l.result].label}</Badge>
                    </Td>
                    <Td label="Salida" className="tabular">
                      {l.checkOutAt ? formatTime(l.checkOutAt, tz) : "—"}
                      {l.autoClosed && <span className="ml-1 text-xs text-zinc-400">(auto)</span>}
                    </Td>
                    <Td label="Detalle" className="text-xs text-zinc-500">{l.reason ?? ""}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} href={(n) => `/admin/asistencias?${qs}&pagina=${n}`} />
          </>
        )}
      </Card>
    </>
  );
}

async function RankingView({ ctx, sp }: { ctx: Ctx; sp: Record<string, string | undefined> }) {
  const period = resolvePeriod(sp, ctx.settings.timezone, "mes");
  const rows = await ctx.db.$queryRaw<{ id: string; firstName: string; lastName: string; visits: number }[]>(Prisma.sql`
    SELECT m.id, m."firstName", m."lastName", COUNT(*)::int AS visits
    FROM "AccessLog" a JOIN "Member" m ON m."tenantId" = a."tenantId" AND m.id = a."memberId"
    WHERE a."tenantId" = ${ctx.tenantId} AND a.result <> 'DENIED' AND a."checkInAt" >= ${period.start} AND a."checkInAt" < ${period.end}
    GROUP BY m.id ORDER BY visits DESC, m."lastName" ASC LIMIT 30`);
  return (
    <>
      <PeriodFilter action="/admin/asistencias" period={period} extra={<input type="hidden" name="vista" value="ranking" />} />
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="Sin ingresos en el período" />
        ) : (
          <ol className="divide-y divide-zinc-100">
            {rows.map((r, i) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                <span className="tabular w-6 text-right text-zinc-400">{i + 1}</span>
                <Link href={`/admin/socios/${r.id}?tab=asistencias`} className="flex-1 font-medium hover:underline">
                  {r.lastName}, {r.firstName}
                </Link>
                <span className="tabular font-semibold">{r.visits}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}

/** Socios con plan vigente que no vienen hace X días (riesgo de abandono). */
async function InactiveView({ ctx, tz }: { ctx: Ctx; tz: string }) {
  const today = todayInTz(tz);
  const since = instantDaysAgo(ctx.settings.inactivityDays);
  const members = await ctx.db.member.findMany({
    where: {
      status: "ACTIVE",
      memberships: { some: { status: "ACTIVE", startDate: { lte: today }, endDate: { gte: today } } },
      accessLogs: { none: { checkInAt: { gte: since }, result: { not: "DENIED" } } },
    },
    orderBy: [{ lastName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      accessLogs: { where: { result: { not: "DENIED" } }, orderBy: { checkInAt: "desc" }, take: 1, select: { checkInAt: true } },
    },
  });
  return (
    <Card>
      <CardHeader title={`${members.length} socios con plan vigente sin venir hace ${ctx.settings.inactivityDays} días o más`} description="Buen momento para escribirles." />
      {members.length === 0 ? (
        <EmptyState title="Nadie en riesgo" description="Todos los socios activos vinieron en el período." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Socio</Th>
              <Th>Última visita</Th>
              <Th>Teléfono</Th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const last = m.accessLogs[0]?.checkInAt;
              return (
                <Tr key={m.id}>
                  <Td main>
                    <Link href={`/admin/socios/${m.id}`} className="hover:underline">
                      {m.lastName}, {m.firstName}
                    </Link>
                  </Td>
                  <Td label="Última visita">{last ? `${formatDate(calendarDateInTz(last, tz))} (hace ${diffDays(today, calendarDateInTz(last, tz))} días)` : "Nunca"}</Td>
                  <Td label="Teléfono">
                    {m.phone ? (
                      <a href={`https://wa.me/${m.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">
                        {m.phone}
                      </a>
                    ) : (
                      "—"
                    )}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
