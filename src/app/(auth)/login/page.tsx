import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/guards";
import { Alert } from "@/components/ui/alert";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await getSession();
  if (session?.context === "STAFF") redirect("/admin");
  if (session?.context === "MEMBER") redirect("/socio");
  if (session?.context === "PLATFORM") redirect("/plataforma");
  const sp = await searchParams;
  return (
    <div className="space-y-4 [&_label]:text-zinc-300">
      <h1 className="font-display text-xl font-bold">Ingresá a tu cuenta</h1>
      {sp.activada && <Alert tone="success">¡Cuenta activada! Ya podés ingresar.</Alert>}
      {sp.recuperada && <Alert tone="success">Contraseña actualizada. Ingresá con la nueva.</Alert>}
      <LoginForm />
      <p className="text-center text-xs text-zinc-500">
        ¿Sos socio y no tenés cuenta? Pedile a tu gimnasio que te envíe la invitación.
      </p>
    </div>
  );
}
