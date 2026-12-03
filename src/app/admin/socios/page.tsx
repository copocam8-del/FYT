import type { Metadata } from "next";
import Link from "next/link";
import { Camera, Plus, Search, Users } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { listMembers, type MemberListFilter } from "@/server/modules/members/service";
import { statusFromLoaded } from "@/server/modules/members/load-status";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { formatDate, todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Socios" };

const FILTERS: { key: MemberListFilter; label: string }[] = [
  { key: "active", label: "Activos" },
  { key: "debt", label: "Con deuda" },
  { key: "expiring", label: "Por vencer" },
  { key: "expired", label: "Vencidos" },
  { key: "no-membership", label: "Sin plan" },
  { key: "new", label: "Nuevos del mes" },
  { key: "inactive", label: "Dados de baja" },
  { key: "all", label: "Todos" },
];

export default async function MembersPage({ searchParams }: PageProps<"/admin/socios">) {
  const ctx = await requireStaff("members.view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const filter = (FILTERS.find((f) => f.key === sp.filtro)?.key ?? "active") as MemberListFilter;
  const page = Number(sp.pagina) || 1;
  const { rows, total, pageSize } = await listMembers(ctx, { q, filter, page });
  const today = todayInTz(ctx.settings.timezone);
  const canCreate = ctx.permissions.has("members.manage");

  const href = (params: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    const merged = { q, filtro: filter, ...params };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "filtro" && v === "active")) u.set(k, String(v));
    const s = u.toString();
    return s ? `/admin/socios?${s}` : "/admin/socios";
  };

  return (
    <>
      <PageHeader
        title="Socios"
        description={`${total} ${total === 1 ? "socio" : "socios"} en esta vista`}
        actions={
          canCreate && (
            <LinkButton href="/admin/socios/nuevo">
              <Plus className="size-4" /> Nuevo socio
            </LinkButton>
          )
        }
      />

      <form className="mb-3 flex gap-2" action="/admin/socios">
        <input type="hidden" name="filtro" value={filter} />
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre, DNI, número o email"
            className="h-10 w-full rounded-lg border border-zinc-300 bg-white pl-9 pr-3 text-[15px] shadow-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </div>
        <button className="h-10 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white">Buscar</button>
      </form>

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={href({ filtro: f.key, pagina: undefined })}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium transition",
              f.key === filter ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-10" />}
            title={q ? "No encontramos socios con esa búsqueda" : "No hay socios en esta vista"}
            action={canCreate && !q ? <LinkButton href="/admin/socios/nuevo">Registrar socio</LinkButton> : undefined}
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Socio</Th>
                  <Th>DNI</Th>
                  <Th>Plan</Th>
                  <Th>Vence</Th>
                  <Th>Estado</Th>
                  <Th className="text-right">Deuda</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const status = statusFromLoaded(ctx.settings, m, today);
                  const name = `${m.lastName}, ${m.firstName}`;
                  return (
                    <Tr key={m.id}>
                      <Td main>
                        <Link href={`/admin/socios/${m.id}`} className="flex items-center gap-3">
                          <Avatar photoId={m.photoId} name={`${m.firstName} ${m.lastName}`} />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-zinc-900 hover:underline">{name}</span>
                            <span className="flex items-center gap-1 text-xs font-normal text-zinc-500">
                              N.º {m.number}
                              {!m.photoId && (
                                <span className="inline-flex items-center gap-0.5 text-amber-600">
                                  · <Camera className="size-3" /> sin foto
                                </span>
                              )}
                            </span>
                          </span>
                        </Link>
                      </Td>
                      <Td label="DNI" className="tabular text-zinc-600">{m.dni}</Td>
                      <Td label="Plan" className="text-zinc-600">{status.latest?.planName ?? "—"}</Td>
                      <Td label="Vence" className="tabular text-zinc-600">{formatDate(status.latest?.endDate)}</Td>
                      <Td label="Estado">
                        <StatusBadge color={status.color} label={m.status === "INACTIVE" ? "Baja" : status.label} />
                      </Td>
                      <Td label="Deuda" className={cn("tabular text-right font-medium", status.overdueCents > 0 ? "text-red-600" : "text-zinc-400")}>
                        {status.overdueCents > 0 ? formatMoney(status.overdueCents / 100, ctx.settings.currency) : "—"}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={total} href={(p) => href({ pagina: p })} />
          </>
        )}
      </Card>
    </>
  );
}
