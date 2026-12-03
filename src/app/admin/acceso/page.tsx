import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { currentOccupancy, peopleInside, todayLogs } from "@/server/modules/access/service";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Reception } from "@/components/access/reception";
import { InsideList } from "@/components/access/inside-list";
import { formatTime } from "@/lib/dates";
import { checkInMemberAction, checkOutAction, overrideAction, scanAction, searchAction } from "./actions";

export const metadata: Metadata = { title: "Recepción" };

export default async function ReceptionPage() {
  const ctx = await requireStaff("access.checkin");
  const tz = ctx.settings.timezone;
  const [logs, occupancy, inside] = await Promise.all([todayLogs(ctx), currentOccupancy(ctx), peopleInside(ctx)]);
  const entries = logs.filter((l) => l.result !== "DENIED").length;

  return (
    <>
      <PageHeader
        title="Recepción"
        description="Control de ingreso con QR, lector o búsqueda."
        actions={
          occupancy && (
            <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-right shadow-sm">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Adentro ahora</p>
              <p className="tabular font-display text-2xl font-bold">
                {occupancy.inside}
                {occupancy.capacity ? <span className="text-base font-medium text-zinc-400"> / {occupancy.capacity}</span> : null}
              </p>
            </div>
          )
        }
      />

      <Reception
        scan={scanAction}
        checkInMember={checkInMemberAction}
        search={searchAction}
        override={overrideAction}
        canOverride={ctx.permissions.has("access.correct")}
        canCollect={ctx.permissions.has("payments.collect")}
        timezone={tz}
        currency={ctx.settings.currency}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Movimientos de hoy" description={`${entries} ingresos registrados`} actions={<Link href="/admin/asistencias" className="text-sm font-medium text-zinc-600 hover:text-zinc-900">Ver todo</Link>} />
          {logs.length === 0 ? (
            <p className="px-5 py-4 text-sm text-zinc-500">Todavía no hubo ingresos hoy.</p>
          ) : (
            <ul className="max-h-[420px] divide-y divide-zinc-100 overflow-y-auto">
              {logs.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-5 py-2">
                  <Avatar photoId={l.member.photoId} name={`${l.member.firstName} ${l.member.lastName}`} size="xs" />
                  <Link href={`/admin/socios/${l.member.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                    {l.member.lastName}, {l.member.firstName}
                  </Link>
                  <span className="tabular text-xs text-zinc-500">
                    {formatTime(l.checkInAt, tz)}
                    {l.checkOutAt && ` → ${formatTime(l.checkOutAt, tz)}`}
                  </span>
                  {l.result === "DENIED" ? <Badge tone="red">Denegado</Badge> : l.result === "WARNED" ? <Badge tone="yellow">Advertencia</Badge> : <Badge tone="green">OK</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        {ctx.modules.has("EXIT_TRACKING") && (
          <Card>
            <CardHeader title="Personas dentro" description="Ingresos sin salida en las últimas 6 horas." />
            <InsideList
              people={inside.map((l) => ({ logId: l.id, memberId: l.member.id, name: `${l.member.lastName}, ${l.member.firstName}`, photoId: l.member.photoId, since: formatTime(l.checkInAt, tz) }))}
              checkOut={checkOutAction}
            />
          </Card>
        )}
      </div>
    </>
  );
}
