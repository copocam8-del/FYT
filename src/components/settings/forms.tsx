"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export type IdentityValues = {
  displayName: string;
  primaryColor: string;
  businessName: string;
  taxId: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  openingHours: string;
  googleReviewUrl: string;
};

export function IdentityForm({ action, values }: { action: FormAction; values: IdentityValues }) {
  const router = useRouter();
  const [color, setColor] = useState(values.primaryColor);
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} className="space-y-4">
      {(state) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre visible del gimnasio" name="displayName" hint="Lo ven los socios y el personal." error={fieldError(state, "displayName")}>
              <Input name="displayName" defaultValue={values.displayName} />
            </Field>
            <Field label="Color principal" name="primaryColor" error={fieldError(state, "primaryColor")}>
              <div className="flex gap-2">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} className="h-10 w-14 cursor-pointer rounded-lg border border-zinc-300" aria-label="Elegir color" />
                <Input name="primaryColor" value={color} onChange={(e) => setColor(e.target.value)} className="font-mono" />
              </div>
            </Field>
            <Field label="Razón social" name="businessName">
              <Input name="businessName" defaultValue={values.businessName} />
            </Field>
            <Field label="CUIT" name="taxId">
              <Input name="taxId" defaultValue={values.taxId} />
            </Field>
            <Field label="Teléfono" name="phone">
              <Input name="phone" defaultValue={values.phone} />
            </Field>
            <Field label="WhatsApp" name="whatsapp" hint="Para el botón de contacto del portal. Ej.: 11 5555-5555">
              <Input name="whatsapp" defaultValue={values.whatsapp} />
            </Field>
            <Field label="Email de contacto" name="email" error={fieldError(state, "email")}>
              <Input name="email" type="email" defaultValue={values.email} />
            </Field>
            <Field label="Dirección" name="address">
              <Input name="address" defaultValue={values.address} />
            </Field>
            <Field label="Enlace para reseñas de Google" name="googleReviewUrl" error={fieldError(state, "googleReviewUrl")}>
              <Input name="googleReviewUrl" defaultValue={values.googleReviewUrl} placeholder="https://g.page/r/…" />
            </Field>
          </div>
          <Field label="Horarios" name="openingHours">
            <Textarea name="openingHours" defaultValue={values.openingHours} rows={3} placeholder={"Lun a vie 7 a 23\nSáb 9 a 14"} />
          </Field>
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function LogoForm({ action, logoUrl }: { action: FormAction; logoUrl: string | null }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex size-20 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logoUrl ? <img src={logoUrl} alt="Logo actual" className="size-full object-contain" /> : <span className="text-xs text-zinc-400">Sin logo</span>}
      </div>
      <ActionForm action={action} onSuccess={() => router.refresh()} resetOnSuccess className="flex flex-wrap items-end gap-2">
        {(state) => (
          <>
            <Field label="Subir logo (PNG, JPG o WebP, máx. 5 MB)" name="logo" error={fieldError(state, "logo")}>
              <Input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="py-1.5" />
            </Field>
            <SubmitButton>Subir</SubmitButton>
          </>
        )}
      </ActionForm>
      {logoUrl && (
        <ActionForm action={action} onSuccess={() => router.refresh()} hideMessage>
          {() => (
            <>
              <input type="hidden" name="remove" value="1" />
              <SubmitButton variant="ghost">Quitar logo</SubmitButton>
            </>
          )}
        </ActionForm>
      )}
    </div>
  );
}

export type RulesValues = {
  debtBlockAfterDays: number;
  expiredAccessPolicy: string;
  frozenAccessPolicy: string;
  dueSoonDays: number;
  inactivityDays: number;
  maxCapacity: number | null;
  defaultGraceDays: number;
  autoLateFee: boolean;
  memberCanSeePhoto: boolean;
  qrBiometricRequired: boolean;
  printedCredentialEnabled: boolean;
  freezeMaxDaysPerYear: number;
  freezeMinDays: number;
  freezeConditions: string;
};

const POLICY_OPTIONS = (
  <>
    <option value="ALLOW">Permitir el ingreso</option>
    <option value="WARN">Permitir con advertencia (amarillo)</option>
    <option value="DENY">Bloquear el ingreso (rojo)</option>
  </>
);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-xl border border-zinc-200 p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function RulesForm({ action, values, freezeEnabled, capacityEnabled }: { action: FormAction; values: RulesValues; freezeEnabled: boolean; capacityEnabled: boolean }) {
  const router = useRouter();
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} className="space-y-5">
      {(state) => (
        <>
          <Section title="Ingreso al gimnasio">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Días de deuda vencida tolerados"
                name="debtBlockAfterDays"
                hint="Dentro de este plazo entra con advertencia; después se bloquea el ingreso hasta que pague. 0 = bloquear apenas vence."
                error={fieldError(state, "debtBlockAfterDays")}
              >
                <Input name="debtBlockAfterDays" type="number" min={0} max={120} defaultValue={values.debtBlockAfterDays} />
              </Field>
              <Field label="Membresía vencida" name="expiredAccessPolicy">
                <Select name="expiredAccessPolicy" defaultValue={values.expiredAccessPolicy}>
                  {POLICY_OPTIONS}
                </Select>
              </Field>
              {freezeEnabled && (
                <Field label="Membresía congelada" name="frozenAccessPolicy">
                  <Select name="frozenAccessPolicy" defaultValue={values.frozenAccessPolicy}>
                    {POLICY_OPTIONS}
                  </Select>
                </Field>
              )}
              <Field label="Avisar vencimiento con (días de anticipación)" name="dueSoonDays" error={fieldError(state, "dueSoonDays")}>
                <Input name="dueSoonDays" type="number" min={0} max={30} defaultValue={values.dueSoonDays} />
              </Field>
              <Field label="Considerar inactivo a quien no viene hace (días)" name="inactivityDays" error={fieldError(state, "inactivityDays")}>
                <Input name="inactivityDays" type="number" min={7} max={180} defaultValue={values.inactivityDays} />
              </Field>
              {capacityEnabled && (
                <Field label="Capacidad máxima (personas)" name="maxCapacity" error={fieldError(state, "maxCapacity")}>
                  <Input name="maxCapacity" type="number" min={1} defaultValue={values.maxCapacity ?? ""} />
                </Field>
              )}
            </div>
          </Section>

          <Section title="Cobranza">
            <Field
              label="Tolerancia para pagar (días)"
              name="defaultGraceDays"
              hint="Días desde el inicio de la membresía para pagar la cuota. Cada plan puede tener la suya."
              error={fieldError(state, "defaultGraceDays")}
              className="max-w-xs"
            >
              <Input name="defaultGraceDays" type="number" min={0} max={60} defaultValue={values.defaultGraceDays} />
            </Field>
            <Checkbox
              name="autoLateFee"
              label="Aplicar recargo por mora automáticamente"
              description="Al vencer la tolerancia, el recargo del plan se suma solo a la cuenta del socio (una sola vez por cuota). Si está apagado, se aplica a mano desde la ficha."
              defaultChecked={values.autoLateFee}
            />
          </Section>

          <Section title="Portal del socio y credenciales">
            <Checkbox
              name="qrBiometricRequired"
              label="Pedir huella o Face ID para mostrar el QR"
              description="Recomendado. Si el celular no tiene, el socio usa su contraseña."
              defaultChecked={values.qrBiometricRequired}
            />
            <Checkbox
              name="printedCredentialEnabled"
              label="Permitir credencial impresa"
              description="Para socios sin celular. Un QR impreso no cambia: si alguien lo fotocopia, puede usarlo. Recepción siempre ve la foto."
              defaultChecked={values.printedCredentialEnabled}
            />
            <Checkbox name="memberCanSeePhoto" label="El socio ve su foto en el portal (no puede cambiarla)" defaultChecked={values.memberCanSeePhoto} />
          </Section>

          {freezeEnabled && (
            <Section title="Congelamiento">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Máximo de días por año" name="freezeMaxDaysPerYear" error={fieldError(state, "freezeMaxDaysPerYear")}>
                  <Input name="freezeMaxDaysPerYear" type="number" min={0} defaultValue={values.freezeMaxDaysPerYear} />
                </Field>
                <Field label="Mínimo de días por congelamiento" name="freezeMinDays" error={fieldError(state, "freezeMinDays")}>
                  <Input name="freezeMinDays" type="number" min={1} defaultValue={values.freezeMinDays} />
                </Field>
              </div>
              <Field label="Condiciones" name="freezeConditions">
                <Textarea name="freezeConditions" defaultValue={values.freezeConditions} rows={2} />
              </Field>
            </Section>
          )}
          <div className="flex justify-end">
            <SubmitButton>Guardar reglas</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ModulesForm({ action, modules }: { action: FormAction; modules: { key: string; name: string; description: string; enabled: boolean }[] }) {
  const router = useRouter();
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} className="space-y-2">
      {() => (
        <>
          {modules.map((m) => (
            <Checkbox key={m.key} name="modules" value={m.key} label={m.name} description={m.description} defaultChecked={m.enabled} />
          ))}
          <div className="flex justify-end pt-2">
            <SubmitButton>Guardar módulos</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}

/** Fila editable (nombre + activo [+ efectivo]) para medios de pago y categorías. */
export function NamedItemForm({ action, name, active, isCash, showCash, isNew }: { action: FormAction; name?: string; active?: boolean; isCash?: boolean; showCash?: boolean; isNew?: boolean }) {
  const router = useRouter();
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} resetOnSuccess={isNew} className="flex flex-wrap items-center gap-3 py-2">
      {(state) => (
        <>
          <Input name="name" defaultValue={name} placeholder={isNew ? "Nuevo…" : undefined} required className="h-9 max-w-56" aria-label="Nombre" aria-invalid={!!fieldError(state, "name")} />
          {showCash && (
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="isCash" defaultChecked={isCash} className="size-4 accent-[var(--accent)]" /> Efectivo
            </label>
          )}
          {!isNew && (
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" name="active" defaultChecked={active} className="size-4 accent-[var(--accent)]" /> Activo
            </label>
          )}
          <SubmitButton size="sm" variant="secondary">
            {isNew ? "Agregar" : "Guardar"}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
