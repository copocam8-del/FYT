import type { Metadata } from "next";
import Link from "next/link";
import { findValidAuthToken } from "@/server/auth/service";
import { PasswordForm } from "../../activar/[token]/activate-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default async function ResetPage({ params }: PageProps<"/recuperar/[token]">) {
  const { token } = await params;
  const record = await findValidAuthToken(token);
  if (!record || record.type !== "PASSWORD_RESET") {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-xl font-bold">Enlace vencido</h1>
        <p className="text-sm text-zinc-400">El enlace no es válido o ya venció.</p>
        <Link href="/recuperar" className="text-sm text-accent">Pedir uno nuevo</Link>
      </div>
    );
  }
  return (
    <div className="space-y-4 [&_label]:text-zinc-300">
      <h1 className="font-display text-xl font-bold">Nueva contraseña</h1>
      <PasswordForm token={token} mode="reset" />
    </div>
  );
}
