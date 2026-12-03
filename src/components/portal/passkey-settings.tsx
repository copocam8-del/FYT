"use client";

import { useState } from "react";
import { Fingerprint } from "lucide-react";
import { removePasskeysAction } from "@/app/socio/qr-actions";

/** Huella / Face ID registrada para mostrar el QR. Quitarla sirve si el socio cambia o pierde el celular. */
export function PasskeySettings({ count }: { count: number }) {
  const [n, setN] = useState(count);
  const [pending, setPending] = useState(false);
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-sm">
      <Fingerprint className="size-5 shrink-0 text-cyan-600" />
      <p className="flex-1 text-zinc-600">
        {n === 0 ? "Todavía no registraste tu huella. Se configura al abrir tu QR en Inicio." : `Registrada en ${n === 1 ? "1 dispositivo" : `${n} dispositivos`}.`}
      </p>
      {n > 0 && (
        <button
          type="button"
          disabled={pending}
          className="text-xs font-semibold text-red-600 underline disabled:opacity-50"
          onClick={async () => {
            if (!confirm("¿Quitar la huella / Face ID? La próxima vez que abras tu QR la vas a registrar de nuevo.")) return;
            setPending(true);
            const res = await removePasskeysAction();
            setPending(false);
            if (res.ok) setN(0);
          }}
        >
          Quitar
        </button>
      )}
    </div>
  );
}
