import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Camera, CalendarClock, ChevronRight, Clock, ScanLine, UserX, Wallet } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { getDashboard } from "@/server/modules/dashboard/service";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { AttendanceChart, HoursChart, RevenueChart } from "@/components/charts/charts";
import { formatMoney, toCents } from "@/lib/money";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Inicio" };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function pctChange(current: number, previous: number): string | null {
  if (!previous) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%`;
}

const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default async function DashboardPage() {
  const ctx = await requireStaff();
  const can = (p: Parameters<typeof ctx.permissions.has>[0]) => ctx.permissions.has(p);
  const showMembers = can("members.view");
  const showFinance = can("finance.view");
  const firstName = ctx.employeeName.split(" ")[0];

  if (!showMembers && !showFinance) {
    return (
      <>
        <PageHeader title={`Hola, ${firstName}`} description={ctx.tenantName} />
        {can("access.checkin") && (
          <LinkButton href="/admin/acceso" size="lg">
            <ScanLine className="size-5" /> Ir a recepción
          </LinkButton>
        )}
      </>
    );
  }

  const d = await getDashboard(ctx);
  const money = (cents: number) => formatMoney(cents / 100, ctx.settings.currency);
  const totals = d.finance?.totals ?? null;
  const lastCashDiff = d.lastClosedCash?.difference ? toCents(d.lastClosedCash.difference) : 0;

  const alerts = [
    showMembers && d.members.debtors > 0 && { icon: AlertTriangle, tone: "text-red-600", text: `${plural(d.members.debtors, "socio", "socios")} con deuda vencida`, href: "/admin/socios?filtro=debt" },
    showMembers && d.members.expiring > 0 && { icon: CalendarClock, tone: "text-amber-600", text: `${plural(d.members.expiring, "membresía vence", "membresías vencen")} en los próximos ${ctx.settings.dueSoonDays} días`, href: "/admin/socios?filtro=expiring" },
    showMembers && d.members.inactive > 0 && { icon: UserX, tone: "text-amber-600", text: `${plural(d.members.inactive, "socio con plan vigente no viene", "socios con plan vigente no vienen")} hace ${ctx.settings.inactivityDays}+ días`, href: "/admin/asistencias?vista=inactivos" },
    showMembers && d.members.noPhoto > 0 && { icon: Camera, tone: "text-zinc-600", text: `${plural(d.members.noPhoto, "socio", "socios")} sin foto`, href: "/admin/socios?filtro=active" },
    showFinance && lastCashDiff !== 0 && { icon: Wallet, tone: "text-red-600", text: `La última caja cerró con diferencia de ${money(lastCashDiff)} (${formatDateTime(d.lastClosedCash!.closedAt, ctx.settings.timezone)})`, href: `/admin/caja/${d.lastClosedCash!.id}` },
  ].filter(Boolean) as { icon: typeof AlertTriangle; tone: string; text: string; href: string }[];

  return (
    <>
      <PageHeader
        title={`Hola, ${firstName}`}
        description={ctx.tenantName}
        actions={
          can("access.checkin") && (
            <LinkButton href="/admin/acceso">
              <ScanLine className="size-4" /> Recepción
            </LinkButton>
          )
        }
      />

      {alerts.length > 0 && (
        <Card className="mb-5">
          <CardHeader title="Alertas" description="Lo importante de hoy, sin recorrer todas las secciones." />
          <ul className="divide-y divide-zinc-100">
            {alerts.map((a) => (
              <li key={a.text}>
                <Link href={a.href} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-zinc-50">
                  <a.icon className={`size-5 shrink-0 ${a.tone}`} />
                  <span className="flex-1">{a.text}</span>
                  <ChevronRight className="size-4 text-zinc-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {showMembers && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">Socios</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Socios" value={d.members.total} hint="Sin contar bajas" href="/admin/socios?filtro=active" />
            <Stat label="Activos" value={d.members.active} hint="Con plan vigente" tone="good" href="/admin/socios?filtro=active" />
            <Stat label="Inactivos" value={d.members.withoutCurrent} hint="Vencidos o sin plan" href="/admin/socios?filtro=expired" />
            <Stat label="Con deuda" value={d.members.debtors} tone={d.members.debtors ? "danger" : undefined} href="/admin/socios?filtro=debt" />
            <Stat label="Por vencer" value={d.members.expiring} tone={d.members.expiring ? "warning" : undefined} hint={`Próximos ${ctx.settings.dueSoonDays} días`} href="/admin/socios?filtro=expiring" />
            <Stat label="Nuevos del mes" value={d.members.new} href="/admin/socios?filtro=new" />
            <Stat label="Bajas del mes" value={d.members.drops} href="/admin/socios?filtro=inactive" />
            <Stat label="Asistencia hoy" value={d.attendance.today} hint={`${d.attendance.week} en 7 días ${pctChange(d.attendance.week, d.attendance.prevWeek) ?? ""}`} href="/admin/asistencias" />
          </div>
        </section>
      )}

      {d.finance && (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">Finanzas</h2>
          <div className={`grid grid-cols-2 gap-3 ${totals ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
            <Stat label="Recaudado hoy" value={money(d.finance.todayCents)} href="/admin/pagos" />
            {totals && (
              <>
                <Stat
                  label="Recaudado del mes"
                  value={money(totals.monthCents)}
                  hint={pctChange(totals.monthCents, totals.prevMonthSamePeriodCents) ? `${pctChange(totals.monthCents, totals.prevMonthSamePeriodCents)} vs. mismo período del mes anterior` : undefined}
                  href="/admin/pagos?periodo=mes"
                />
                <Stat label="Gastos del mes" value={money(totals.expensesMonthCents)} href="/admin/gastos" />
                <Stat label="Ganancia estimada" value={money(totals.profitMonthCents)} tone={totals.profitMonthCents >= 0 ? "good" : "danger"} hint="Cobros − gastos del mes" />
              </>
            )}
            <Stat label="Deuda acumulada" value={money(d.finance.overdueCents)} tone={d.finance.overdueCents ? "danger" : undefined} href="/admin/socios?filtro=debt" />
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {totals && (
          <Card>
            <CardHeader title="Recaudación diaria" description="Últimos 30 días" />
            <CardBody>
              <RevenueChart data={totals.daily.map((p) => ({ label: dayLabel(p.date), value: p.value }))} currency={ctx.settings.currency} />
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Asistencia diaria" description="Ingresos por día, últimos 30 días" />
          <CardBody>
            <AttendanceChart data={d.attendance.daily.map((p) => ({ label: dayLabel(p.date), value: p.value }))} />
          </CardBody>
        </Card>
        <Card className={totals ? "lg:col-span-2" : undefined}>
          <CardHeader
            title="Horarios de concurrencia"
            description="Ingresos por hora (últimos 30 días)"
            actions={
              d.attendance.peak.length > 0 && (
                <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" /> Pico: {d.attendance.peak.map((h) => `${h.hour} h`).join(", ")}
                  </span>
                  <span>Más tranquilos: {d.attendance.low.map((h) => `${h.hour} h`).join(", ")}</span>
                </div>
              )
            }
          />
          <CardBody>
            <HoursChart data={d.attendance.hours.filter((h) => h.hour >= 6 && h.hour <= 23).map((h) => ({ label: `${h.hour}h`, value: h.value }))} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
