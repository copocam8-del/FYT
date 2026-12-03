import type { Metadata } from "next";
import Link from "next/link";
import { RequestResetForm } from "./request-form";

export const metadata: Metadata = { title: "Recuperar contraseña" };

export default function RecoverPage() {
  return (
    <div className="space-y-4 [&_label]:text-zinc-300">
      <div>
        <h1 className="font-display text-xl font-bold">Recuperar contraseña</h1>
        <p className="mt-1 text-sm text-zinc-400">Te enviamos un enlace para elegir una nueva.</p>
      </div>
      <RequestResetForm />
      <Link href="/login" className="block text-center text-sm text-zinc-400 hover:text-white">Volver</Link>
    </div>
  );
}
