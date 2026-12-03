"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

type DialogProps = {
  title: string;
  description?: string;
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  triggerClassName?: string;
  /** El contenido recibe `close` para cerrar el diálogo (por ejemplo, tras guardar). */
  children: (close: () => void) => ReactNode;
  wide?: boolean;
};

/** Diálogo modal accesible (usa <dialog> nativo). En celular ocupa la parte inferior de la pantalla. */
export function Dialog({ title, description, triggerLabel, triggerVariant = "secondary", triggerSize = "md", triggerClassName, children, wide }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const close = () => setOpen(false);

  return (
    <>
      <Button variant={triggerVariant} size={triggerSize} className={triggerClassName} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <dialog
        ref={ref}
        onClose={close}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        className={`m-0 mt-auto w-full max-w-none rounded-t-2xl bg-white p-0 shadow-2xl backdrop:bg-black/50 sm:m-auto sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
      >
        {open && (
          <div className="max-h-[85vh] overflow-y-auto">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-zinc-100 bg-white px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
                {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
              </div>
              <button type="button" onClick={close} className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" aria-label="Cerrar">
                <X className="size-5" />
              </button>
            </div>
            <div className="px-5 py-4">{children(close)}</div>
          </div>
        )}
      </dialog>
    </>
  );
}
