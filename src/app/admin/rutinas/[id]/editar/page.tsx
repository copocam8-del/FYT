import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { editorOptions, loadRoutineForEdit, toDraft } from "@/server/modules/routines/editor-data";
import { PageHeader } from "@/components/ui/page-header";
import { RoutineEditor } from "@/components/routines/routine-editor";
import { saveRoutineAction } from "../../actions";

export const metadata: Metadata = { title: "Editar rutina" };

export default async function EditRoutinePage({ params }: PageProps<"/admin/rutinas/[id]/editar">) {
  const ctx = await requireStaff("routines.manage");
  const { id } = await params;
  const [routine, exercises] = await Promise.all([loadRoutineForEdit(ctx, id), editorOptions(ctx)]);
  if (!routine) notFound();
  if (routine.status === "ARCHIVED") redirect(`/admin/rutinas/${id}`);
  return (
    <>
      <PageHeader title={`Editar: ${routine.name}`} description="Los cambios quedan registrados en la auditoría." back={{ href: `/admin/rutinas/${id}`, label: "Rutina" }} />
      <RoutineEditor
        action={saveRoutineAction.bind(null, id)}
        exercises={exercises}
        initial={toDraft(routine)}
        member={routine.member ? { id: routine.member.id, name: `${routine.member.firstName} ${routine.member.lastName}` } : { id: "", name: "Plantilla" }}
        allowTemplate={false}
      />
    </>
  );
}
