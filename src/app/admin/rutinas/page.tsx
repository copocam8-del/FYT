import type { Metadata } from "next";
import Link from "next/link";
import { Dumbbell, Plus } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { LinkButton } from "@/components/ui/button";
import { calendarDateInTz, formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Rutinas" };

export default async function RoutinesPage({ searchParams }: PageProps<"/admin/rutinas">) {
  const ctx = await requireStaff("routines.manage");
  const q = String((await searchParams).q ?? "").trim();
  const memberFilter = q
    ? { member: { OR: [{ firstName: { contains: q, mode: "insensitive" as const } }, { lastName: { contains: q, mode: "insensitive" as const } }, { dni: { contains: q } }] } }
    : {};
  const [routines, templates] = await Promise.all([
    ctx.db.routine.findMany({
      where: { status: "ACTIVE", isTemplate: false, ...memberFilter },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: { member: { select: { id: true, firstName: true, lastName: true } }, trainer: { select: { firstName: true, lastName: true } }, _count: { select: { days: true } } },
    }),
    ctx.db.routine.findMany({ where: { isTemplate: true, status: "ACTIVE" }, orderBy: { name: "asc" }, include: { _count: { select: { days: true } } } }),
  ]);

  return (
    <>
      <PageHeader
        title="Rutinas"
        description="Rutinas vigentes de los socios y plantillas reutilizables."
        actions={
          <>
            <LinkButton href="/admin/rutinas/ejercicios" variant="secondary">
              <Dumbbell className="size-4" /> Ejercicios
            </LinkButton>
            <LinkButton href="/admin/rutinas/nueva">
              <Plus className="size-4" /> Nueva rutina
            </LinkButton>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader
            title="Rutinas vigentes"
            actions={
              <form className="flex gap-2">
                <input name="q" defaultValue={q} placeholder="Buscar socio…" className="h-9 w-48 rounded-lg border border-zinc-300 px-3 text-sm" />
              </form>
            }
          />
          {routines.length === 0 ? (
            <EmptyState title="No hay rutinas" description={q ? "Ningún socio coincide con la búsqueda." : "Creá una desde acá o desde la ficha del socio."} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Socio</Th>
                  <Th>Rutina</Th>
                  <Th>Entrenador</Th>
                  <Th>Actualizada</Th>
                </tr>
              </thead>
              <tbody>
                {routines.map((r) => (
                  <Tr key={r.id}>
                    <Td main>
                      <Link href={`/admin/rutinas/${r.id}`} className="hover:underline">
                        {r.member ? `${r.member.lastName}, ${r.member.firstName}` : "—"}
                      </Link>
                    </Td>
                    <Td label="Rutina">
                      {r.name} <span className="text-xs text-zinc-500">· {r._count.days} días</span>
                    </Td>
                    <Td label="Entrenador">{r.trainer ? `${r.trainer.firstName} ${r.trainer.lastName}` : "—"}</Td>
                    <Td label="Actualizada" className="tabular">{formatDate(calendarDateInTz(r.updatedAt, ctx.settings.timezone))}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Plantillas" description="Asignalas a varios socios." />
          {templates.length === 0 ? (
            <p className="px-5 py-4 text-sm text-zinc-500">Todavía no hay plantillas. Al crear una rutina, marcá “Guardar como plantilla”.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {templates.map((t) => (
                <li key={t.id}>
                  <Link href={`/admin/rutinas/${t.id}`} className="flex justify-between px-5 py-3 text-sm hover:bg-zinc-50">
                    <span className="font-medium">{t.name}</span>
                    <span className="text-zinc-500">{t._count.days} días</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
