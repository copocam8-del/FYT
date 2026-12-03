import type { Metadata } from "next";
import { Dumbbell } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { getActiveRoutine } from "@/server/modules/routines/service";
import { PortalTitle } from "@/components/portal/section";
import { RoutineView } from "@/components/routines/routine-view";

export const metadata: Metadata = { title: "Mi rutina" };

export default async function MemberRoutinePage() {
  const ctx = await requireMember();
  const routine = await getActiveRoutine(ctx.db, ctx.memberId);
  if (!routine) {
    return (
      <>
        <PortalTitle title="Mi rutina" />
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center">
          <Dumbbell className="size-10 text-zinc-300" />
          <p className="font-semibold">Todavía no tenés una rutina asignada</p>
          <p className="text-sm text-zinc-500">Pedísela a tu entrenador: cuando la cargue, la vas a ver acá.</p>
        </div>
      </>
    );
  }
  return (
    <>
      <PortalTitle title={routine.name} subtitle="Tu rutina actual" />
      <RoutineView routine={routine} compact />
    </>
  );
}
