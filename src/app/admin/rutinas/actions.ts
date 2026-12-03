"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { runAction, type ActionState } from "@/server/actions";
import { ValidationError } from "@/server/errors";
import { archiveRoutine, assignTemplate, createExercise, createRoutine, setExerciseActive, updateRoutine, type RoutineInput } from "@/server/modules/routines/service";

function parsePayload(formData: FormData): RoutineInput {
  try {
    return JSON.parse(String(formData.get("payload") ?? "{}")) as RoutineInput;
  } catch {
    throw new ValidationError("No se pudo leer la rutina.");
  }
}

export async function saveRoutineAction(routineId: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let target = "";
  const result = await runAction(async () => {
    const ctx = await requireStaff("routines.manage");
    const input = parsePayload(formData);
    if (routineId) {
      await updateRoutine(ctx, routineId, input);
      target = `/admin/rutinas/${routineId}`;
    } else {
      const r = await createRoutine(ctx, input);
      target = `/admin/rutinas/${r.id}`;
    }
    revalidatePath("/admin/rutinas");
    return { status: "success", message: "Rutina guardada." };
  });
  if (result.status === "success" && target) redirect(target);
  return result;
}

export async function archiveRoutineAction(routineId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("routines.manage");
    await archiveRoutine(ctx, routineId);
    revalidatePath(`/admin/rutinas/${routineId}`);
    return { status: "success", message: "Rutina archivada." };
  });
}

export async function assignTemplateAction(templateId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let target = "";
  const result = await runAction(async () => {
    const ctx = await requireStaff("routines.manage");
    const memberId = String(formData.get("memberId") ?? "");
    if (!memberId) throw new ValidationError("Elegí el socio.", { memberId: ["Requerido"] });
    const r = await assignTemplate(ctx, templateId, memberId);
    target = `/admin/rutinas/${r.id}`;
    return { status: "success", message: "Plantilla asignada." };
  });
  if (result.status === "success" && target) redirect(target);
  return result;
}

export async function createExerciseAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("routines.manage");
    await createExercise(ctx, {
      name: String(formData.get("name") ?? ""),
      muscleGroup: String(formData.get("muscleGroup") ?? ""),
      description: String(formData.get("description") ?? ""),
    });
    revalidatePath("/admin/rutinas/ejercicios");
    return { status: "success", message: "Ejercicio agregado." };
  });
}

export async function toggleExerciseAction(exerciseId: string, active: boolean): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("routines.manage");
    await setExerciseActive(ctx, exerciseId, active);
    revalidatePath("/admin/rutinas/ejercicios");
    return { status: "success", message: active ? "Ejercicio activado." : "Ejercicio desactivado." };
  });
}
