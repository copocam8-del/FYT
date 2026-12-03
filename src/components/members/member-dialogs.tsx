"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check } from "lucide-react";
import type { ActionState } from "@/server/actions";
import { Dialog } from "@/components/ui/dialog";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;
type Method = { id: string; name: string; isCash: boolean };

function useCloseAndRefresh(close: () => void) {
  const router = useRouter();
  return () => {
    close();
    router.refresh();
  };
}

export function PaymentDialog({
  action,
  methods,
  suggestedAmount,
  cashOpen,
  triggerVariant = "primary",
  triggerSize = "md",
}: {
  action: FormAction;
  methods: Method[];
  suggestedAmount: string;
  cashOpen: boolean;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
}) {
  return (
    <Dialog title="Registrar pago" description="El pago se imputa a la deuda más antigua. Si sobra, queda saldo a favor." triggerLabel="Cobrar" triggerVariant={triggerVariant} triggerSize={triggerSize}>
      {(close) => <PaymentFormBody action={action} methods={methods} suggestedAmount={suggestedAmount} cashOpen={cashOpen} close={close} />}
    </Dialog>
  );
}

function PaymentFormBody({ action, methods, suggestedAmount, cashOpen, close }: { action: FormAction; methods: Method[]; suggestedAmount: string; cashOpen: boolean; close: () => void }) {
  const done = useCloseAndRefresh(close);
  const defaultMethod = methods.find((m) => (cashOpen ? m.isCash : !m.isCash)) ?? methods[0];
  return (
    <ActionForm action={action} onSuccess={done}>
      {(state) => (
        <>
          <Field label="Importe" name="amount" required error={fieldError(state, "amount")}>
            <Input name="amount" defaultValue={suggestedAmount} inputMode="decimal" required autoFocus className="text-lg font-semibold" />
          </Field>
          <Field label="Medio de pago" name="methodId" required error={fieldError(state, "methodId")} hint={!cashOpen ? "La caja está cerrada: para cobrar en efectivo, abrila primero." : undefined}>
            <Select name="methodId" defaultValue={defaultMethod?.id} required>
              {methods.map((m) => (
                <option key={m.id} value={m.id} disabled={m.isCash && !cashOpen}>
                  {m.name}
                  {m.isCash && !cashOpen ? " (caja cerrada)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Referencia" name="reference" hint="N.º de operación, comprobante, etc. (opcional)">
            <Input name="reference" />
          </Field>
          <div className="flex justify-end gap-2">
            <SubmitButton size="lg" pendingText="Registrando…">Registrar pago</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export type PlanOption = { id: string; name: string; price: string; priceLabel: string; durationLabel: string; isTrial: boolean };

export function AssignPlanDialog({
  action,
  plans,
  methods,
  suggestedStart,
  cashOpen,
  canEditPrice,
  canCollect,
  label,
}: {
  action: FormAction;
  plans: PlanOption[];
  methods: Method[];
  suggestedStart: string;
  cashOpen: boolean;
  canEditPrice: boolean;
  canCollect: boolean;
  label: string;
}) {
  return (
    <Dialog title={label} description="Se crea la membresía y el cargo de la cuota en la cuenta corriente." triggerLabel={label} triggerVariant="secondary">
      {(close) => <AssignPlanBody {...{ action, plans, methods, suggestedStart, cashOpen, canEditPrice, canCollect, close }} />}
    </Dialog>
  );
}

function AssignPlanBody({
  action,
  plans,
  methods,
  suggestedStart,
  cashOpen,
  canEditPrice,
  canCollect,
  close,
}: Omit<Parameters<typeof AssignPlanDialog>[0], "label"> & { close: () => void }) {
  const done = useCloseAndRefresh(close);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [collect, setCollect] = useState(canCollect);
  const plan = plans.find((p) => p.id === planId);
  const defaultMethod = methods.find((m) => (cashOpen ? m.isCash : !m.isCash)) ?? methods[0];
  if (!plans.length) return <Alert tone="warning">No hay planes activos. Creá uno en Planes.</Alert>;
  return (
    <ActionForm action={action} onSuccess={done}>
      {(state) => (
        <>
          <Field label="Plan" name="planId" required error={fieldError(state, "planId")}>
            <Select name="planId" value={planId} onChange={(e) => setPlanId(e.target.value)} required>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.priceLabel} ({p.durationLabel})
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Fecha de inicio" name="startDate" error={fieldError(state, "startDate")} hint="Sugerida: al terminar el período anterior.">
              <Input name="startDate" type="date" defaultValue={suggestedStart} required />
            </Field>
            {canEditPrice && (
              <Field label="Precio" name="price" error={fieldError(state, "price")} hint="Cambialo solo para precios especiales.">
                <Input key={planId} name="price" defaultValue={plan?.price} inputMode="decimal" />
              </Field>
            )}
          </div>
          <Field label="Notas" name="notes">
            <Input name="notes" placeholder="Opcional" />
          </Field>
          {canCollect && plan && Number(plan.price) > 0 && (
            <div className="rounded-lg border border-zinc-200 p-3">
              <Checkbox name="collect" checked={collect} onChange={(e) => setCollect(e.target.checked)} label="Cobrar ahora" description="Registra el pago en la misma operación." />
              {collect && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Importe" name="payAmount" error={fieldError(state, "payAmount")}>
                    <Input key={planId} name="payAmount" defaultValue={plan.price} inputMode="decimal" />
                  </Field>
                  <Field label="Medio de pago" name="payMethodId" error={fieldError(state, "methodId")}>
                    <Select name="payMethodId" defaultValue={defaultMethod?.id}>
                      {methods.map((m) => (
                        <option key={m.id} value={m.id} disabled={m.isCash && !cashOpen}>
                          {m.name}
                          {m.isCash && !cashOpen ? " (caja cerrada)" : ""}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end">
            <SubmitButton size="lg">Confirmar</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ManualChargeDialog({ action, today }: { action: FormAction; today: string }) {
  return (
    <Dialog title="Agregar cargo" description="Productos, inscripción u otros conceptos que el socio debe." triggerLabel="Agregar cargo" triggerVariant="secondary" triggerSize="sm">
      {(close) => <ManualChargeBody action={action} today={today} close={close} />}
    </Dialog>
  );
}

function ManualChargeBody({ action, today, close }: { action: FormAction; today: string; close: () => void }) {
  const done = useCloseAndRefresh(close);
  return (
    <ActionForm action={action} onSuccess={done}>
      {(state) => (
        <>
          <Field label="Concepto" name="description" required error={fieldError(state, "description")}>
            <Input name="description" required placeholder="Ej.: Proteína 1 kg" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Importe" name="amount" required error={fieldError(state, "amount")}>
              <Input name="amount" inputMode="decimal" required />
            </Field>
            <Field label="Vence" name="dueDate" error={fieldError(state, "dueDate")}>
              <Input name="dueDate" type="date" defaultValue={today} />
            </Field>
          </div>
          <div className="flex justify-end">
            <SubmitButton>Agregar</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Diálogo genérico que pide un motivo (anulaciones, bajas, cancelaciones). */
export function ReasonDialog({
  title,
  description,
  triggerLabel,
  triggerVariant = "ghost",
  triggerSize = "sm",
  action,
  confirmLabel,
  danger,
  extra,
  reasonRequired = true,
}: {
  title: string;
  description?: string;
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  action: FormAction;
  confirmLabel: string;
  danger?: boolean;
  extra?: ReactNode;
  reasonRequired?: boolean;
}) {
  return (
    <Dialog title={title} description={description} triggerLabel={triggerLabel} triggerVariant={triggerVariant} triggerSize={triggerSize}>
      {(close) => <ReasonBody action={action} close={close} confirmLabel={confirmLabel} danger={danger} extra={extra} reasonRequired={reasonRequired} />}
    </Dialog>
  );
}

function ReasonBody({ action, close, confirmLabel, danger, extra, reasonRequired }: { action: FormAction; close: () => void; confirmLabel: string; danger?: boolean; extra?: ReactNode; reasonRequired: boolean }) {
  const done = useCloseAndRefresh(close);
  return (
    <ActionForm action={action} onSuccess={done}>
      {(state) => (
        <>
          <Field label="Motivo" name="reason" required={reasonRequired} error={fieldError(state, "reason")}>
            <Textarea name="reason" required={reasonRequired} minLength={reasonRequired ? 3 : undefined} autoFocus />
          </Field>
          {extra}
          <div className="flex justify-end">
            <SubmitButton variant={danger ? "danger" : "primary"}>{confirmLabel}</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function FreezeDialog({ action, today, maxDays, minDays }: { action: FormAction; today: string; maxDays: number; minDays: number }) {
  return (
    <Dialog title="Congelar membresía" description={`El vencimiento se extiende por los días congelados. Mínimo ${minDays} días, máximo ${maxDays} por año.`} triggerLabel="Congelar" triggerVariant="ghost" triggerSize="sm">
      {(close) => <FreezeBody action={action} today={today} close={close} minDays={minDays} />}
    </Dialog>
  );
}

function FreezeBody({ action, today, close, minDays }: { action: FormAction; today: string; close: () => void; minDays: number }) {
  const done = useCloseAndRefresh(close);
  return (
    <ActionForm action={action} onSuccess={done}>
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Desde" name="startDate" required error={fieldError(state, "startDate")}>
              <Input name="startDate" type="date" defaultValue={today} required />
            </Field>
            <Field label="Días" name="days" required error={fieldError(state, "days")}>
              <Input name="days" type="number" min={minDays} defaultValue={minDays} required />
            </Field>
          </div>
          <Field label="Motivo" name="reason" required error={fieldError(state, "reason")}>
            <Input name="reason" required placeholder="Viaje, lesión, etc." />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Congelar</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Botón que ejecuta una acción sin formulario (con confirmación opcional). */
export function ActionButton({
  action,
  children,
  confirm,
  variant = "secondary",
  size = "sm",
}: {
  action: () => Promise<ActionState>;
  children: ReactNode;
  confirm?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<ActionState | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const res = await action();
            setMessage(res);
            router.refresh();
          });
        }}
      >
        {pending ? "Procesando…" : children}
      </Button>
      {message?.status === "error" && <span className="text-xs text-red-600">{message.message}</span>}
    </span>
  );
}

/** Invitación al portal: muestra el link para copiarlo si no hay email configurado. */
export function InviteButton({ action, label }: { action: () => Promise<ActionState<{ link: string; emailSent: boolean }>>; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionState<{ link: string; emailSent: boolean }> | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await action();
            setResult(res);
            router.refresh();
          })
        }
      >
        {pending ? "Generando…" : label}
      </Button>
      {result?.status === "error" && <Alert tone="error">{result.message}</Alert>}
      {result?.status === "success" && result.data && (
        <Alert tone="success" title={result.message}>
          {result.data.emailSent ? (
            "Se envió el email con el acceso."
          ) : (
            <>
              <p className="mb-2">El envío de emails no está configurado. Mandale este enlace por WhatsApp:</p>
              <div className="flex gap-2">
                <input readOnly value={result.data.link} className="min-w-0 flex-1 rounded border border-emerald-300 bg-white px-2 py-1 text-xs" />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(result.data!.link);
                    setCopied(true);
                  }}
                >
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </>
          )}
        </Alert>
      )}
    </div>
  );
}
