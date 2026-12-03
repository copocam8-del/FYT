"use client";

import { ActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestResetAction } from "../actions";

export function RequestResetForm() {
  return (
    <ActionForm action={requestResetAction}>
      {(state) =>
        state.status === "success" ? null : (
          <>
            <Field label="Email" name="email">
              <Input name="email" type="email" required autoComplete="email" />
            </Field>
            <SubmitButton className="w-full" size="lg">Enviar enlace</SubmitButton>
          </>
        )
      }
    </ActionForm>
  );
}
