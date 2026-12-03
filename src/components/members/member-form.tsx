"use client";

import type { Member } from "@/generated/prisma/client";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { toInputDate } from "@/lib/dates";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  member?: Pick<Member, "firstName" | "lastName" | "dni" | "birthDate" | "phone" | "email" | "address" | "notes" | "joinedAt"> | null;
  submitLabel: string;
};

export function MemberForm({ action, member, submitLabel }: Props) {
  return (
    <ActionForm action={action}>
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" name="firstName" required error={fieldError(state, "firstName")}>
              <Input name="firstName" defaultValue={member?.firstName} required autoComplete="off" autoFocus={!member} />
            </Field>
            <Field label="Apellido" name="lastName" required error={fieldError(state, "lastName")}>
              <Input name="lastName" defaultValue={member?.lastName} required autoComplete="off" />
            </Field>
            <Field label="DNI" name="dni" required error={fieldError(state, "dni")}>
              <Input name="dni" defaultValue={member?.dni} required inputMode="numeric" autoComplete="off" />
            </Field>
            <Field label="Fecha de nacimiento" name="birthDate" error={fieldError(state, "birthDate")}>
              <Input name="birthDate" type="date" defaultValue={toInputDate(member?.birthDate)} />
            </Field>
            <Field label="Teléfono" name="phone" error={fieldError(state, "phone")}>
              <Input name="phone" type="tel" defaultValue={member?.phone ?? ""} inputMode="tel" />
            </Field>
            <Field label="Email" name="email" error={fieldError(state, "email")} hint="Necesario para invitarlo al portal.">
              <Input name="email" type="email" defaultValue={member?.email ?? ""} inputMode="email" />
            </Field>
            <Field label="Dirección" name="address" className="sm:col-span-2" error={fieldError(state, "address")}>
              <Input name="address" defaultValue={member?.address ?? ""} />
            </Field>
            <Field label="Fecha de inscripción" name="joinedAt" error={fieldError(state, "joinedAt")} hint="Si la dejás vacía, se toma hoy.">
              <Input name="joinedAt" type="date" defaultValue={toInputDate(member?.joinedAt)} />
            </Field>
            <Field label="Observaciones" name="notes" className="sm:col-span-2" error={fieldError(state, "notes")}>
              <Textarea name="notes" defaultValue={member?.notes ?? ""} placeholder="Lesiones, indicaciones médicas, preferencias…" />
            </Field>
          </div>
          <div className="flex justify-end">
            <SubmitButton size="lg">{submitLabel}</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
