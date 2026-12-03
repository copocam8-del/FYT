"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ActionState } from "@/server/actions";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";

type ItemDraft = { key: number; exerciseId: string; sets: string; reps: string; weight: string; restSeconds: string; notes: string };
type DayDraft = { key: number; name: string; items: ItemDraft[] };

export type RoutineDraft = {
  name: string;
  goal: string;
  notes: string;
  progression: string;
  days: { name: string; items: { exerciseId: string; sets: number | null; reps: string | null; weight: string | null; restSeconds: number | null; notes: string | null }[] }[];
};

let seq = 0;
const nextKey = () => ++seq;
const emptyItem = (): ItemDraft => ({ key: nextKey(), exerciseId: "", sets: "3", reps: "10", weight: "", restSeconds: "60", notes: "" });

function move<T>(arr: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const copy = [...arr];
  [copy[i], copy[j]] = [copy[j], copy[i]];
  return copy;
}

export function RoutineEditor({
  action,
  exercises,
  initial,
  member,
  members,
  allowTemplate,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  exercises: { id: string; name: string; muscleGroup: string | null }[];
  initial?: RoutineDraft;
  /** Socio fijo (al crear desde la ficha o al editar). */
  member?: { id: string; name: string } | null;
  /** Lista para elegir socio cuando no viene fijo. */
  members?: { id: string; name: string }[];
  allowTemplate: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [goal, setGoal] = useState(initial?.goal ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [progression, setProgression] = useState(initial?.progression ?? "");
  const [memberId, setMemberId] = useState(member?.id ?? "");
  const [isTemplate, setIsTemplate] = useState(false);
  const [days, setDays] = useState<DayDraft[]>(() =>
    initial?.days.length
      ? initial.days.map((d) => ({
          key: nextKey(),
          name: d.name,
          items: d.items.map((i) => ({
            key: nextKey(),
            exerciseId: i.exerciseId,
            sets: i.sets?.toString() ?? "",
            reps: i.reps ?? "",
            weight: i.weight ?? "",
            restSeconds: i.restSeconds?.toString() ?? "",
            notes: i.notes ?? "",
          })),
        }))
      : [{ key: nextKey(), name: "Día 1", items: [emptyItem()] }],
  );

  const groups = new Map<string, typeof exercises>();
  for (const e of exercises) {
    const g = e.muscleGroup ?? "Otros";
    groups.set(g, [...(groups.get(g) ?? []), e]);
  }

  const updateDay = (di: number, patch: Partial<DayDraft>) => setDays((ds) => ds.map((d, i) => (i === di ? { ...d, ...patch } : d)));
  const updateItem = (di: number, ii: number, patch: Partial<ItemDraft>) =>
    setDays((ds) => ds.map((d, i) => (i === di ? { ...d, items: d.items.map((it, j) => (j === ii ? { ...it, ...patch } : it)) } : d)));

  const payload = JSON.stringify({
    memberId: isTemplate ? null : memberId || null,
    isTemplate,
    name,
    goal: goal || null,
    notes: notes || null,
    progression: progression || null,
    days: days.map((d) => ({
      name: d.name,
      items: d.items
        .filter((i) => i.exerciseId)
        .map((i) => ({
          exerciseId: i.exerciseId,
          sets: i.sets ? Number(i.sets) : null,
          reps: i.reps || null,
          weight: i.weight || null,
          restSeconds: i.restSeconds ? Number(i.restSeconds) : null,
          notes: i.notes || null,
        })),
    })),
  });

  return (
    <ActionForm action={action} className="space-y-5">
      {() => (
        <>
          <input type="hidden" name="payload" value={payload} />
          <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 sm:p-5">
            {member ? (
              <Field label="Socio" name="member">
                <Input value={member.name} disabled readOnly />
              </Field>
            ) : (
              <div className="space-y-2">
                <Field label="Socio" name="memberId" required={!isTemplate}>
                  <Select value={memberId} onChange={(e) => setMemberId(e.target.value)} disabled={isTemplate}>
                    <option value="">Elegí un socio…</option>
                    {members?.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                {allowTemplate && <Checkbox name="tpl" label="Guardar como plantilla" description="Para reutilizarla con varios socios." checked={isTemplate} onChange={(e) => setIsTemplate(e.target.checked)} />}
              </div>
            )}
            <Field label="Nombre de la rutina" name="name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ej.: Fuerza 3 días" />
            </Field>
            <Field label="Objetivo" name="goal">
              <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ej.: hipertrofia, bajar de peso…" />
            </Field>
          </div>

          {days.map((day, di) => (
            <section key={day.key} className="rounded-xl border border-zinc-200 bg-white">
              <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 px-4 py-3">
                <Input value={day.name} onChange={(e) => updateDay(di, { name: e.target.value })} className="max-w-xs font-semibold" aria-label="Nombre del día" />
                <div className="ml-auto flex gap-1">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setDays((ds) => move(ds, di, -1))} disabled={di === 0} aria-label="Subir día">
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setDays((ds) => move(ds, di, 1))} disabled={di === days.length - 1} aria-label="Bajar día">
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setDays((ds) => ds.filter((_, i) => i !== di))} disabled={days.length === 1} aria-label="Quitar día">
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="divide-y divide-zinc-100">
                {day.items.map((it, ii) => (
                  <div key={it.key} className="grid grid-cols-4 items-end gap-2 px-4 py-3 sm:grid-cols-[minmax(180px,2fr)_70px_90px_100px_90px_auto]">
                    <label className="col-span-4 text-xs text-zinc-500 sm:col-span-1">
                      Ejercicio
                      <Select value={it.exerciseId} onChange={(e) => updateItem(di, ii, { exerciseId: e.target.value })} className="mt-1">
                        <option value="">Elegí…</option>
                        {[...groups.entries()].map(([g, list]) => (
                          <optgroup key={g} label={g}>
                            {list.map((e) => (
                              <option key={e.id} value={e.id}>
                                {e.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </Select>
                    </label>
                    <label className="text-xs text-zinc-500">
                      Series
                      <Input value={it.sets} onChange={(e) => updateItem(di, ii, { sets: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className="mt-1" />
                    </label>
                    <label className="text-xs text-zinc-500">
                      Reps
                      <Input value={it.reps} onChange={(e) => updateItem(di, ii, { reps: e.target.value })} className="mt-1" placeholder="10 / 8-12" />
                    </label>
                    <label className="text-xs text-zinc-500">
                      Peso
                      <Input value={it.weight} onChange={(e) => updateItem(di, ii, { weight: e.target.value })} className="mt-1" placeholder="20 kg" />
                    </label>
                    <label className="text-xs text-zinc-500">
                      Desc. (s)
                      <Input value={it.restSeconds} onChange={(e) => updateItem(di, ii, { restSeconds: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className="mt-1" />
                    </label>
                    <div className="col-span-4 flex justify-end gap-1 sm:col-span-1">
                      <Button type="button" variant="ghost" size="sm" onClick={() => updateDay(di, { items: move(day.items, ii, -1) })} disabled={ii === 0} aria-label="Subir">
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => updateDay(di, { items: move(day.items, ii, 1) })} disabled={ii === day.items.length - 1} aria-label="Bajar">
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => updateDay(di, { items: day.items.filter((_, j) => j !== ii) })} aria-label="Quitar ejercicio">
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    <Input value={it.notes} onChange={(e) => updateItem(di, ii, { notes: e.target.value })} placeholder="Observaciones (opcional)" className="col-span-4 sm:col-span-6" />
                  </div>
                ))}
              </div>
              <div className="px-4 py-3">
                <Button type="button" variant="secondary" size="sm" onClick={() => updateDay(di, { items: [...day.items, emptyItem()] })}>
                  <Plus className="size-4" /> Agregar ejercicio
                </Button>
              </div>
            </section>
          ))}
          <Button type="button" variant="secondary" onClick={() => setDays((ds) => [...ds, { key: nextKey(), name: `Día ${ds.length + 1}`, items: [emptyItem()] }])}>
            <Plus className="size-4" /> Agregar día
          </Button>

          <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 sm:p-5">
            <Field label="Indicaciones" name="notes">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Entrada en calor, técnica, cuidados…" />
            </Field>
            <Field label="Progresión" name="progression">
              <Textarea value={progression} onChange={(e) => setProgression(e.target.value)} rows={3} placeholder="Ej.: subir 2,5 kg cuando completes todas las series" />
            </Field>
          </div>
          <div className="flex justify-end">
            <SubmitButton size="lg">Guardar rutina</SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
