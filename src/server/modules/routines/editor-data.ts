import type { ServiceContext } from "@/server/context";
import type { RoutineDraft } from "@/components/routines/routine-editor";
import { routineInclude } from "./service";

export async function editorOptions(ctx: ServiceContext) {
  return ctx.db.exercise.findMany({ where: { active: true }, orderBy: [{ muscleGroup: "asc" }, { name: "asc" }], select: { id: true, name: true, muscleGroup: true } });
}

export async function loadRoutineForEdit(ctx: ServiceContext, id: string) {
  return ctx.db.routine.findUnique({ where: { id }, include: { ...routineInclude, member: { select: { id: true, firstName: true, lastName: true } } } });
}

export function toDraft(r: NonNullable<Awaited<ReturnType<typeof loadRoutineForEdit>>>): RoutineDraft {
  return {
    name: r.name,
    goal: r.goal ?? "",
    notes: r.notes ?? "",
    progression: r.progression ?? "",
    days: r.days.map((d) => ({
      name: d.name,
      items: d.items.map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps, weight: i.weight, restSeconds: i.restSeconds, notes: i.notes })),
    })),
  };
}
