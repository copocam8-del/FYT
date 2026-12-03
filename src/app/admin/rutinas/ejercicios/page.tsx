import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/members/member-dialogs";
import { ExerciseForm } from "@/components/routines/exercise-form";
import { cn } from "@/lib/cn";
import { createExerciseAction, toggleExerciseAction } from "../actions";

export const metadata: Metadata = { title: "Ejercicios" };

export default async function ExercisesPage() {
  const ctx = await requireStaff("routines.manage");
  const exercises = await ctx.db.exercise.findMany({ orderBy: [{ active: "desc" }, { muscleGroup: "asc" }, { name: "asc" }], include: { _count: { select: { items: true } } } });
  const groups = new Map<string, typeof exercises>();
  for (const e of exercises) groups.set(e.muscleGroup ?? "Otros", [...(groups.get(e.muscleGroup ?? "Otros") ?? []), e]);

  return (
    <>
      <PageHeader title="Biblioteca de ejercicios" description="Los ejercicios en uso no se borran: se desactivan." back={{ href: "/admin/rutinas", label: "Rutinas" }} />
      <Card className="mb-4">
        <CardHeader title="Agregar ejercicio" />
        <CardBody>
          <ExerciseForm action={createExerciseAction} />
        </CardBody>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...groups.entries()].map(([g, list]) => (
          <Card key={g}>
            <CardHeader title={g} description={`${list.length} ejercicios`} />
            <ul className="divide-y divide-zinc-100">
              {list.map((e) => (
                <li key={e.id} className={cn("flex items-center justify-between gap-2 px-5 py-2.5 text-sm", !e.active && "text-zinc-400")}>
                  <span>
                    {e.name} {!e.active && <Badge>Inactivo</Badge>}
                  </span>
                  <ActionButton action={toggleExerciseAction.bind(null, e.id, !e.active)} variant="ghost">
                    {e.active ? "Desactivar" : "Activar"}
                  </ActionButton>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
