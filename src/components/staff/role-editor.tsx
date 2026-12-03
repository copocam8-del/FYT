"use client";

import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/actions";
import { ActionForm, fieldError } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function RoleEditor({
  action,
  groups,
  name,
  granted,
  locked,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  groups: { label: string; permissions: { key: string; label: string }[] }[];
  name?: string;
  granted: string[];
  locked?: boolean;
}) {
  const router = useRouter();
  const set = new Set(granted);
  return (
    <ActionForm action={action} onSuccess={() => router.refresh()} resetOnSuccess={!name} className="space-y-4">
      {(state) => (
        <>
          <Field label="Nombre del rol" name="name" error={fieldError(state, "name")}>
            <Input name="name" defaultValue={name} required disabled={locked} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {groups.map((g) => (
              <fieldset key={g.label} disabled={locked}>
                <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">{g.label}</legend>
                {g.permissions.map((p) => (
                  <label key={p.key} className="flex items-start gap-2 py-1 text-sm">
                    <input type="checkbox" name="permissions" value={p.key} defaultChecked={locked || set.has(p.key)} className="mt-0.5 size-4 accent-[var(--accent)]" />
                    {p.label}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          {!locked && (
            <div className="flex justify-end">
              <SubmitButton>{name ? "Guardar cambios" : "Crear rol"}</SubmitButton>
            </div>
          )}
        </>
      )}
    </ActionForm>
  );
}
