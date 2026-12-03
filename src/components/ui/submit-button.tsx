"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

type Props = ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize; pendingText?: string };

/** Botón de envío que se deshabilita mientras el formulario se procesa (evita dobles cobros). */
export function SubmitButton({ children, pendingText, disabled, ...props }: Props) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? (pendingText ?? "Guardando…") : children}
    </Button>
  );
}
