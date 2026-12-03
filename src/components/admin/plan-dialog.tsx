"use client";

import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";

export type PlanFormValues = {
  name: string;
  description: string;
  price: string;
  durationValue: number;
  durationUnit: "DAY" | "WEEK" | "MONTH";
  graceDays: number;
  lateFee: string;
  debtAccessPolicy: "" | "ALLOW" | "WARN" | "DENY";
  conditions: string;
  isTrial: boolean;
  active: boolean;
};

const EMPTY: PlanFormValues = {
  name: "",
  description: "",
  price: "",
  durationValue: 1,
  durationUnit: "MONTH",
  graceDays: 0,
  lateFee: "",
  debtAccessPolicy: "",
  conditions: "",
  isTrial: false,
  active: true,
};

export function PlanDialog({
  action,
  initial,
  trialsEnabled,
  triggerLabel,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: PlanFormValues;
  trialsEnabled: boolean;
  triggerLabel: string;
}) {
  const router = useRouter();
  const v = initial ?? EMPTY;
  return (
    <Dialog title={initial ? "Editar plan" : "Nuevo plan"} triggerLabel={triggerLabel} triggerVariant={initial ? "ghost" : "primary"} triggerSize={initial ? "sm" : "md"} wide>
      {(close) => (
        <ActionForm
          action={action}
          onSuccess={() => {
            close();
            router.refresh();
          }}
        >
          {(state) => (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre" name="name" required error={fieldError(state, "name")}>
                  <Input name="name" defaultValue={v.name} required placeholder="Ej.: Pase libre mensual" />
                </Field>
                <Field label="Precio" name="price" required error={fieldError(state, "priceCents")}>
                  <Input name="price" defaultValue={v.price} inputMode="decimal" required placeholder="35.000" />
                </Field>
                <Field label="Duración" name="durationValue" required error={fieldError(state, "durationValue")}>
                  <div className="flex gap-2">
                    <Input name="durationValue" type="number" min={1} defaultValue={v.durationValue} className="w-24" required />
                    <Select name="durationUnit" defaultValue={v.durationUnit}>
                      <option value="DAY">días</option>
                      <option value="WEEK">semanas</option>
                      <option value="MONTH">meses</option>
                    </Select>
                  </div>
                </Field>
                <Field label="Días de gracia para pagar" name="graceDays" hint="Desde el inicio de la membresía" error={fieldError(state, "graceDays")}>
                  <Input name="graceDays" type="number" min={0} defaultValue={v.graceDays} />
                </Field>
                <Field label="Recargo por mora" name="lateFee" hint="Opcional. Se aplica manualmente desde la ficha." error={fieldError(state, "lateFeeCents")}>
                  <Input name="lateFee" defaultValue={v.lateFee} inputMode="decimal" />
                </Field>
                <Field label="Acceso con deuda" name="debtAccessPolicy" hint="Si querés una regla distinta a la general">
                  <Select name="debtAccessPolicy" defaultValue={v.debtAccessPolicy}>
                    <option value="">Usar la regla general del gimnasio</option>
                    <option value="ALLOW">Permitir</option>
                    <option value="WARN">Permitir con advertencia</option>
                    <option value="DENY">Bloquear</option>
                  </Select>
                </Field>
              </div>
              <Field label="Descripción" name="description">
                <Input name="description" defaultValue={v.description} placeholder="Opcional. La ve el socio." />
              </Field>
              <Field label="Condiciones" name="conditions">
                <Textarea name="conditions" defaultValue={v.conditions} rows={2} placeholder="Opcional" />
              </Field>
              <div className="flex flex-wrap gap-6">
                <Checkbox name="active" label="Activo" description="Los planes inactivos no se pueden asignar." defaultChecked={v.active} />
                {trialsEnabled && <Checkbox name="isTrial" label="Clase de prueba" description="Se asigna una sola vez por socio." defaultChecked={v.isTrial} />}
              </div>
              <div className="flex justify-end">
                <SubmitButton>Guardar</SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      )}
    </Dialog>
  );
}
