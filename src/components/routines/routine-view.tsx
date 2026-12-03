import { Dumbbell } from "lucide-react";

type Item = { id: string; sets: number | null; reps: string | null; weight: string | null; restSeconds: number | null; notes: string | null; exercise: { name: string; muscleGroup: string | null } };
type Day = { id: string; name: string; items: Item[] };
export type RoutineViewData = { name: string; goal: string | null; notes: string | null; progression: string | null; days: Day[]; trainer: { firstName: string; lastName: string } | null };

function rest(s: number | null) {
  if (!s) return null;
  return s >= 60 ? `${Math.floor(s / 60)}′${s % 60 ? ` ${s % 60}″` : ""}` : `${s}″`;
}

/** Vista de una rutina: la usan el panel (entrenador) y el portal del socio. */
export function RoutineView({ routine, compact }: { routine: RoutineViewData; compact?: boolean }) {
  return (
    <div className="space-y-4">
      {(routine.goal || routine.trainer) && (
        <div className="text-sm text-zinc-600">
          {routine.goal && <p>Objetivo: <span className="font-medium text-zinc-900">{routine.goal}</span></p>}
          {routine.trainer && <p>Entrenador: {routine.trainer.firstName} {routine.trainer.lastName}</p>}
        </div>
      )}
      {routine.days.map((day) => (
        <section key={day.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <h3 className="border-b border-zinc-100 bg-zinc-50 px-4 py-2.5 font-display text-base font-bold">{day.name}</h3>
          <ol className="divide-y divide-zinc-100">
            {day.items.map((it, i) => (
              <li key={it.id} className="flex gap-3 px-4 py-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-zinc-900">{it.exercise.name}</p>
                  <p className="tabular text-sm text-zinc-700">
                    {[it.sets && it.reps ? `${it.sets} × ${it.reps}` : it.sets ? `${it.sets} series` : it.reps, it.weight, rest(it.restSeconds) && `desc. ${rest(it.restSeconds)}`].filter(Boolean).join(" · ") || "—"}
                  </p>
                  {it.notes && <p className="mt-0.5 text-xs text-zinc-500">{it.notes}</p>}
                </div>
                {!compact && it.exercise.muscleGroup && <span className="hidden shrink-0 text-xs text-zinc-400 sm:block">{it.exercise.muscleGroup}</span>}
              </li>
            ))}
            {day.items.length === 0 && (
              <li className="flex items-center gap-2 px-4 py-3 text-sm text-zinc-500">
                <Dumbbell className="size-4" /> Sin ejercicios
              </li>
            )}
          </ol>
        </section>
      ))}
      {routine.notes && (
        <div className="rounded-xl bg-zinc-50 p-4 text-sm">
          <p className="font-semibold">Indicaciones</p>
          <p className="mt-1 whitespace-pre-line text-zinc-700">{routine.notes}</p>
        </div>
      )}
      {routine.progression && (
        <div className="rounded-xl bg-zinc-50 p-4 text-sm">
          <p className="font-semibold">Progresión</p>
          <p className="mt-1 whitespace-pre-line text-zinc-700">{routine.progression}</p>
        </div>
      )}
    </div>
  );
}
