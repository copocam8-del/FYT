"use client";

import Link from "next/link";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { loginAction } from "../actions";

export function LoginForm() {
  return (
    <ActionForm action={loginAction}>
      {(state) => (
        <>
          <Field label="Email" name="email" error={fieldError(state, "email")}>
            <Input name="email" type="email" autoComplete="email" required autoFocus inputMode="email" />
          </Field>
          <Field label="Contraseña" name="password" error={fieldError(state, "password")}>
            <Input name="password" type="password" autoComplete="current-password" required />
          </Field>
          <SubmitButton className="w-full" size="lg" pendingText="Ingresando…">
            Ingresar
          </SubmitButton>
          <p className="text-center text-sm">
            <Link href="/recuperar" className="text-zinc-400 hover:text-white">
              Olvidé mi contraseña
            </Link>
          </p>
        </>
      )}
    </ActionForm>
  );
}
