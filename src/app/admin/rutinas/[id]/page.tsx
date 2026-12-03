import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { loadRoutineForEdit } from "@/server/modules/routines/editor-data";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { RoutineView } from "@/components/routines/routine-view";
import { AssignTemplateForm } from "@/components/routines/assign-template";
import { ActionButton } from "@/components/members/member-dialogs";
import { PrintButton } from "@/components/ui/print-button";
import { calendarDateInTz, formatDate } from "@/lib/dates";
import { archiveRoutineAction, assignTemplateAction } from "../actions";

export const metadata: Metadata = { title: "Rutina" };

export default async function RoutinePage({ params }: PageProps<"/admin/rutinas/[id]">) {
  const ctx = await requireStaff("routines.manage");
  const { id } = await params;
  const routine = await loadRoutineForEdit(ctx, id);
  if (!routine) notFound();
  const archived = routine.status === "ARCHIVED";
  const members = routine.isTemplate
    ? await ctx.db.member.findMany({ where: { status: "ACTIVE" }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], select: { id: true, firstName: true, lastName: true, dni: true } })
    : [];

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={routine.name}
          description={
            routine.isTemplate
              ? "Plantilla"
              : routine.member
                ? `${routine.member.firstName} ${routine.member.lastName}${routine.startDate ? ` · desde ${formatDate(routine.startDate)}` : ""}`
                : undefined
          }
          back={routine.member ? { href: `/admin/socios/${routine.member.id}?tab=rutinas`, label: "Ficha del socio" } : { href: "/admin/rutinas", label: "Rutinas" }}
          actions={
            <>
              <PrintButton label="Imprimir" />
              {!archived && (
                <>
                  <LinkButton href={`/admin/rutinas/${id}/editar`} variant="secondary">
                    <Pencil className="size-4" /> Editar
                  </LinkButton>
                  <ActionButton action={archiveRoutineAction.bind(null, id)} confirm="¿Archivar esta rutina? Queda en el historial y deja de verse como vigente." size="md">
                    Archivar
                  </ActionButton>
                </>
              )}
            </>
          }
        />
      </div>
      {archived && (
        <Alert tone="info" className="mb-4" title="Rutina archivada">
          Es parte del historial{routine.archivedAt ? ` desde el ${formatDate(calendarDateInTz(routine.archivedAt, ctx.settings.timezone))}` : ""}. No se puede editar.
        </Alert>
      )}
      {routine.isTemplate && (
        <Card className="no-print mb-4">
          <CardHeader title="Asignar esta plantilla" description="Se crea una copia para el socio; podés ajustarla después sin cambiar la plantilla." />
          <CardBody>
            <AssignTemplateForm action={assignTemplateAction.bind(null, id)} members={members.map((m) => ({ id: m.id, name: `${m.lastName}, ${m.firstName} (${m.dni})` }))} />
          </CardBody>
        </Card>
      )}
      <div className="max-w-3xl">
        <p className="mb-3 hidden font-display text-xl font-bold print:block">
          {ctx.tenantName} — {routine.name} {routine.member && `· ${routine.member.firstName} ${routine.member.lastName}`}
        </p>
        {archived && <Badge className="mb-3">Archivada</Badge>}
        <RoutineView routine={routine} />
      </div>
    </>
  );
}
