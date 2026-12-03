import type { Metadata } from "next";
import Link from "next/link";
import { findValidAuthToken } from "@/server/auth/service";
import { PasswordForm } from "./activate-form";

export const metadata: Metadata = { title: "Activar cuenta" };

export default async function ActivatePage({ params }: PageProps<"/activar/[token]">) {
  const { token } = await params;
  const record = await findValidAuthToken(token);
  if (!record || record.type !== "INVITE") {
    return (
      <div className="space-y-3">
        <h1 className="font-display text-xl font-bold">Enlace vencido</h1>
        <p className="text-sm text-zinc-400">Este enlace de invitación no es válido o ya venció. Pedile a tu gimnasio que te envíe uno nuevo.</p>
        <Link href="/login" className="text-sm text-accent">Ir a ingresar</Link>
      </div>
    );
  }
  return (
    <div className="space-y-4 [&_label]:text-zinc-300">
      <div>
        <h1 className="font-display text-xl font-bold">¡Hola, {record.user.name.split(" ")[0]}!</h1>
        <p className="mt-1 text-sm text-zinc-400">Elegí una contraseña para activar tu cuenta ({record.user.email}).</p>
      </div>
      <PasswordForm token={token} mode="activate" />
    </div>
  );
}
