"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ActionState } from "@/server/actions";
import { FormMessage } from "./form-message";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: (state: ActionState) => ReactNode;
  onSuccess?: (state: ActionState) => void;
  className?: string;
  resetOnSuccess?: boolean;
  hideMessage?: boolean;
};

/** Formulario conectado a una server action, con mensajes de error/éxito y errores por campo. */
export function ActionForm({ action, children, onSuccess, className, resetOnSuccess, hideMessage }: Props) {
  const [state, formAction] = useActionState(action, { status: "idle" } as ActionState);
  const formRef = useRef<HTMLFormElement>(null);
  const handled = useRef<ActionState | null>(null);

  useEffect(() => {
    if (state.status === "success" && handled.current !== state) {
      handled.current = state;
      if (resetOnSuccess) formRef.current?.reset();
      onSuccess?.(state);
    }
  }, [state, onSuccess, resetOnSuccess]);

  return (
    <form ref={formRef} action={formAction} className={className ?? "space-y-4"}>
      {!hideMessage && <FormMessage state={state} />}
      {children(state)}
    </form>
  );
}

export function fieldError(state: ActionState, name: string): string[] | undefined {
  return state.status === "error" ? state.fieldErrors?.[name] : undefined;
}
