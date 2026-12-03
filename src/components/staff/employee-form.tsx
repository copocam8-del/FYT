"use client";

import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export type EmployeeFormValues = {
  firstName: string;
  lastName: string;
  dni: string;
  email: string;
  phone: string;
  position: string;
  hireDate: string;
  salary: string;
  schedule: string;
  notes: string;
  roleId: string;
};

export function EmployeeForm({
  action,
  roles,
  initial,
  roleLocked,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  roles: { id: string; name: string }[];
  initial?: EmployeeFormValues;
  roleLocked?: boolean;
}) {
  const v = initial;
  return (
    <ActionForm action={action} className="space-y-4">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre" name="firstName" required error={fieldError(state, "firstName")}>
              <Input name="firstName" defaultValue={v?.firstName} required />
            </Field>
            <Field label="Apellido" name="lastName" required error={fieldError(state, "lastName")}>
              <Input name="lastName" defaultValue={v?.lastName} required />
            </Field>
            <Field label="Rol en el sistema" name="roleId" hint="Define qué puede ver y hacer en el panel." error={fieldError(state, "roleId")}>
              <Select name="roleId" defaultValue={v?.roleId ?? ""} disabled={roleLocked}>
                <option value="">Sin acceso al sistema</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
              {roleLocked && <input type="hidden" name="roleId" value={v?.roleId ?? ""} />}
            </Field>
            <Field label="Puesto" name="position">
              <Input name="position" defaultValue={v?.position} placeholder="Ej.: recepcionista turno mañana" />
            </Field>
            <Field label="Email" name="email" hint="Necesario para darle acceso al panel." error={fieldError(state, "email")}>
              <Input name="email" type="email" defaultValue={v?.email} />
            </Field>
            <Field label="Teléfono" name="phone">
              <Input name="phone" defaultValue={v?.phone} />
            </Field>
            <Field label="DNI" name="dni">
              <Input name="dni" defaultValue={v?.dni} inputMode="numeric" />
            </Field>
            <Field label="Fecha de ingreso" name="hireDate">
              <Input name="hireDate" type="date" defaultValue={v?.hireDate} />
            </Field>
            <Field label="Sueldo" name="salary" error={fieldError(state, "salary")}>
              <Input name="salary" defaultValue={v?.salary} inputMode="decimal" />
            </Field>
            <Field label="Horario" name="schedule">
              <Input name="schedule" defaultValue={v?.schedule} placeholder="Lun a vie 7 a 13" />
            </Field>
          </div>
          <Field label="Notas" name="notes">
            <Textarea name="notes" defaultValue={v?.notes} rows={2} />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
