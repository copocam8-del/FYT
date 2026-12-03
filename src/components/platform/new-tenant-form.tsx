"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { ActionState } from "@/server/actions";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";

type Result = ActionState<{ link: string; emailSent: boolean; id: string }>;

const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export function NewTenantForm({ action, modules }: { action: (prev: Result, fd: FormData) => Promise<Result>; modules: { key: string; name: string; description: string }[] }) {
  const [state, formAction] = useActionState(action, { status: "idle" } as Result);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const err = (k: string) => (state.status === "error" ? state.fieldErrors?.[k]?.[0] : undefined);

  if (state.status === "success" && state.data) {
    return (
      <Alert tone="success" title={state.message}>
        {state.data.emailSent ? <p>Se le envió el email al dueño.</p> : <p className="mb-2">El email no está configurado. Mandale este enlace al dueño para que cree su contraseña:</p>}
        <input readOnly value={state.data.link} className="mt-1 w-full rounded border border-emerald-300 bg-white px-2 py-1 text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Link href={`/plataforma/${state.data.id}`} className="mt-3 inline-block font-semibold underline">
          Ver gimnasio
        </Link>
      </Alert>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state.status === "error" && <Alert tone="error">{state.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre del gimnasio" name="name" required error={err("name")}>
          <Input
            name="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
            required
          />
        </Field>
        <Field label="Identificador" name="slug" hint="Único. Solo minúsculas, números y guiones." required error={err("slug")}>
          <Input
            name="slug"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            required
          />
        </Field>
        <Field label="Nombre del dueño" name="ownerFirstName" required error={err("ownerFirstName")}>
          <Input name="ownerFirstName" required />
        </Field>
        <Field label="Apellido del dueño" name="ownerLastName" required error={err("ownerLastName")}>
          <Input name="ownerLastName" required />
        </Field>
        <Field label="Email del dueño" name="ownerEmail" hint="Recibe la invitación para crear su contraseña." required error={err("ownerEmail")} className="sm:col-span-2">
          <Input name="ownerEmail" type="email" required />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-zinc-700">Módulos opcionales</legend>
        {modules.map((m) => (
          <Checkbox key={m.key} name="modules" value={m.key} label={m.name} description={m.description} />
        ))}
      </fieldset>
      <div className="flex justify-end">
        <SubmitButton>Crear gimnasio</SubmitButton>
      </div>
    </form>
  );
}
