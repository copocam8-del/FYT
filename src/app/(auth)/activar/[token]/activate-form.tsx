"use client";

import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { activateAction, resetPasswordAction } from "../../actions";

export function PasswordForm({ token, mode }: { token: string; mode: "activate" | "reset" }) {
  return (
    <ActionForm action={mode === "activate" ? activateAction : resetPasswordAction}>
      {(state) => (
        <>
          <input type="hidden" name="token" value={token} />
          <Field label="Nueva contraseña" name="password" error={fieldError(state, "password")} hint="Mínimo 8 caracteres, con letras y números.">
            <Input name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <Field label="Repetí la contraseña" name="confirm" error={fieldError(state, "confirm")}>
            <Input name="confirm" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          {mode === "activate" && (
            <label className="flex items-start gap-2 text-sm text-zinc-300">
              <input type="checkbox" name="terms" required className="mt-1 accent-[var(--accent)]" />
              <span>
                Acepto los <a href="/legal/terminos" target="_blank" className="underline">términos y condiciones</a> y la{" "}
                <a href="/legal/privacidad" target="_blank" className="underline">política de privacidad</a>, incluido el tratamiento de mi foto y mis datos para el control de acceso.
              </span>
            </label>
          )}
          <SubmitButton className="w-full" size="lg">
            {mode === "activate" ? "Activar cuenta" : "Guardar contraseña"}
          </SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
