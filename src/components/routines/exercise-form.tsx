"use client";

import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function ExerciseForm({ action }: { action: (prev: ActionState, formData: FormData) => Promise<ActionState> }) {
  const router = useRouter();
  return (
    <ActionForm action={action} resetOnSuccess onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto] sm:items-end">
      {(state) => (
        <>
          <Field label="Nombre" name="name" required error={fieldError(state, "name")}>
            <Input name="name" required />
          </Field>
          <Field label="Grupo muscular" name="muscleGroup">
            <Input name="muscleGroup" placeholder="Piernas, Pecho…" list="muscle-groups" />
          </Field>
          <Field label="Descripción" name="description">
            <Input name="description" placeholder="Opcional" />
          </Field>
          <SubmitButton>Agregar</SubmitButton>
          <datalist id="muscle-groups">
            {["Piernas", "Pecho", "Espalda", "Hombros", "Brazos", "Core", "Glúteos", "Cardio", "Movilidad"].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </>
      )}
    </ActionForm>
  );
}
