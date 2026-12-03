import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { editorOptions } from "@/server/modules/routines/editor-data";
import { PageHeader } from "@/components/ui/page-header";
import { RoutineEditor } from "@/components/routines/routine-editor";
import { saveRoutineAction } from "../actions";

export const metadata: Metadata = { title: "Nueva rutina" };

export default async function NewRoutinePage({ searchParams }: PageProps<"/admin/rutinas/nueva">) {
  const ctx = await requireStaff("routines.manage");
  const socio = String((await searchParams).socio ?? "");
  const [exercises, member, members] = await Promise.all([
    editorOptions(ctx),
    socio ? ctx.db.member.findUnique({ where: { id: socio }, select: { id: true, firstName: true, lastName: true } }) : null,
    socio ? [] : ctx.db.member.findMany({ where: { status: "ACTIVE" }, orderBy: [{ lastName: "asc" }, { firstName: "asc" }], select: { id: true, firstName: true, lastName: true, dni: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="Nueva rutina"
        description={member ? `Para ${member.firstName} ${member.lastName}. La rutina vigente anterior pasa al historial.` : undefined}
        back={member ? { href: `/admin/socios/${member.id}?tab=rutinas`, label: "Ficha del socio" } : { href: "/admin/rutinas", label: "Rutinas" }}
      />
      <RoutineEditor
        action={saveRoutineAction.bind(null, null)}
        exercises={exercises}
        member={member ? { id: member.id, name: `${member.firstName} ${member.lastName}` } : null}
        members={members.map((m) => ({ id: m.id, name: `${m.lastName}, ${m.firstName} (${m.dni})` }))}
        allowTemplate
      />
    </>
  );
}
