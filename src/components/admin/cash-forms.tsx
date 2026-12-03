"use client";

import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Dialog } from "@/components/ui/dialog";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export function OpenCashForm({ action }: { action: FormAction }) {
  const router = useRouter();
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
      {(state) => (
        <>
          <Field label="Efectivo inicial" name="openingAmount" required error={fieldError(state, "openingAmount")}>
            <Input name="openingAmount" inputMode="decimal" defaultValue="0" required />
          </Field>
          <Field label="Notas" name="notes">
            <Input name="notes" placeholder="Opcional" />
          </Field>
          <SubmitButton size="lg">Abrir caja</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function CloseCashDialog({ action, expected }: { action: FormAction; expected: string }) {
  const router = useRouter();
  return (
    <Dialog title="Cerrar caja" description={`Contá el efectivo. El sistema espera ${expected}.`} triggerLabel="Cerrar caja" triggerVariant="dark">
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
              <Field label="Efectivo contado" name="countedAmount" required error={fieldError(state, "countedAmount")}>
                <Input name="countedAmount" inputMode="decimal" required autoFocus className="text-lg font-semibold" />
              </Field>
              <Field label="Observaciones" name="notes">
                <Input name="notes" placeholder="Opcional (explicá diferencias si las hay)" />
              </Field>
              <div className="flex justify-end">
                <SubmitButton size="lg">Cerrar caja</SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      )}
    </Dialog>
  );
}

export function CashMovementDialog({ action }: { action: FormAction }) {
  const router = useRouter();
  return (
    <Dialog title="Movimiento de caja" description="Retiros, depósitos u otros movimientos en efectivo." triggerLabel="Registrar movimiento" triggerVariant="secondary">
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
              <Field label="Tipo" name="type" required>
                <Select name="type" defaultValue="WITHDRAWAL">
                  <option value="WITHDRAWAL">Retiro de efectivo</option>
                  <option value="DEPOSIT">Depósito / ingreso de cambio</option>
                  <option value="INCOME">Otro ingreso</option>
                  <option value="EXPENSE">Otro egreso</option>
                </Select>
              </Field>
              <Field label="Importe" name="amount" required error={fieldError(state, "amount")}>
                <Input name="amount" inputMode="decimal" required />
              </Field>
              <Field label="Concepto" name="concept" required error={fieldError(state, "concept")}>
                <Input name="concept" required placeholder="Ej.: retiro del dueño" />
              </Field>
              <div className="flex justify-end">
                <SubmitButton>Registrar</SubmitButton>
              </div>
            </>
          )}
        </ActionForm>
      )}
    </Dialog>
  );
}

export function ExpenseDialog({ action, categories, today, cashOpen }: { action: FormAction; categories: { id: string; name: string }[]; today: string; cashOpen: boolean }) {
  const router = useRouter();
  return (
    <Dialog title="Registrar gasto" triggerLabel="Nuevo gasto" triggerVariant="primary">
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
                <Field label="Categoría" name="categoryId" required error={fieldError(state, "categoryId")}>
                  <Select name="categoryId" required>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Fecha" name="date" error={fieldError(state, "date")}>
                  <Input name="date" type="date" defaultValue={today} />
                </Field>
              </div>
              <Field label="Descripción" name="description" required error={fieldError(state, "description")}>
                <Input name="description" required placeholder="Ej.: factura de luz" />
              </Field>
              <Field label="Importe" name="amount" required error={fieldError(state, "amount")}>
                <Input name="amount" inputMode="decimal" required />
              </Field>
              <Checkbox name="paidFromCash" label="Pagado con efectivo de la caja" description={cashOpen ? "Se registra como egreso en la caja abierta." : "La caja está cerrada."} disabled={!cashOpen} />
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
