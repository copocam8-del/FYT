"use client";

import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function ChangePasswordForm({ action }: { action: (prev: ActionState, formData: FormData) => Promise<ActionState> }) {
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      {(state) => (
        <>
          <Field label="Contraseña actual" name="current" error={fieldError(state, "current")}>
            <Input name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="Nueva contraseña" name="password" hint="Mínimo 8 caracteres, con letras y números." error={fieldError(state, "password")}>
            <Input name="password" type="password" autoComplete="new-password" required />
          </Field>
          <Field label="Repetila" name="confirm" error={fieldError(state, "confirm")}>
            <Input name="confirm" type="password" autoComplete="new-password" required />
          </Field>
          <SubmitButton className="w-full">Cambiar contraseña</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
