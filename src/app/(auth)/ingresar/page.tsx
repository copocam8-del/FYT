import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Building2, ShieldCheck, UserRound, ChevronRight } from "lucide-react";
import { getSession } from "@/server/auth/guards";
import { listAccessOptions } from "@/server/auth/session";
import { chooseAccessAction, logoutAction } from "../actions";

export const metadata: Metadata = { title: "Elegí dónde entrar" };

export default async function ChooseAccessPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const options = await listAccessOptions(session.userId);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-xl font-bold">¿Dónde querés entrar?</h1>
      {options.length === 0 ? (
        <p className="text-sm text-zinc-400">Tu usuario no tiene accesos activos. Si creés que es un error, consultá con tu gimnasio.</p>
      ) : (
        <ul className="space-y-2">
          {options.map((o) => (
            <li key={`${o.kind}-${"tenantId" in o ? o.tenantId : "p"}`}>
              <form action={chooseAccessAction}>
                <input type="hidden" name="kind" value={o.kind} />
                {"tenantId" in o && <input type="hidden" name="tenantId" value={o.tenantId} />}
                <button className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-left transition hover:border-accent hover:bg-white/10">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-accent/15 text-accent">
                    {o.kind === "PLATFORM" ? <ShieldCheck className="size-5" /> : o.kind === "STAFF" ? <Building2 className="size-5" /> : <UserRound className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{o.label}</span>
                    <span className="block text-xs text-zinc-400">{"detail" in o ? o.detail : "Dueño del software"}</span>
                  </span>
                  <ChevronRight className="size-4 text-zinc-500" />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={logoutAction}>
        <button className="w-full text-center text-sm text-zinc-400 hover:text-white">Cerrar sesión</button>
      </form>
    </div>
  );
}
