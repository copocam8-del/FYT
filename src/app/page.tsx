import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/guards";

/** La raíz redirige según la sesión: panel, portal, plataforma o login. */
export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.context === "STAFF") redirect("/admin");
  if (session.context === "MEMBER") redirect("/socio");
  if (session.context === "PLATFORM") redirect("/plataforma");
  redirect("/ingresar");
}
