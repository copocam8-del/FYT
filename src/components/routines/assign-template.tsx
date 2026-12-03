"use client";

import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function AssignTemplateForm({ action, members }: { action: (prev: ActionState, formData: FormData) => Promise<ActionState>; members: { id: string; name: string }[] }) {
  return (
    <ActionForm action={action} className="flex flex-wrap items-end gap-2">
      {(state) => (
        <>
          <Field label="Asignar a" name="memberId" error={fieldError(state, "memberId")} className="min-w-64 flex-1">
            <Select name="memberId" required defaultValue="">
              <option value="">Elegí un socio…</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton>Asignar</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
