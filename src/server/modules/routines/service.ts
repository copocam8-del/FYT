import { z } from "zod";
import { assertCan, type ServiceContext } from "@/server/context";
import type { TenantDb, TenantTx } from "@/server/db/tenant";
import { audit } from "@/server/audit";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { todayInTz } from "@/lib/dates";

/**
 * RUTINAS (sección 10)
 * - Una rutina activa por socio. Al asignar una nueva, la anterior se ARCHIVA (= historial de rutinas).
 * - Editar una rutina la actualiza al instante en el portal del socio; el cambio queda auditado con la versión anterior.
 * - Las plantillas (isTemplate) se copian a socios.
 */

const itemSchema = z.object({
  exerciseId: z.string().min(1, "Elegí el ejercicio"),
  sets: z.coerce.number().int().min(0).max(50).nullable().optional(),
  reps: z.string().trim().max(30).nullable().optional(),
  weight: z.string().trim().max(30).nullable().optional(),
  restSeconds: z.coerce.number().int().min(0).max(1800).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

const daySchema = z.object({
  name: z.string().trim().min(1, "Nombrá el día").max(80),
  items: z.array(itemSchema).max(40),
});

export const routineSchema = z.object({
  memberId: z.string().nullable().optional(),
  trainerId: z.string().nullable().optional(),
  name: z.string().trim().min(2, "Nombrá la rutina").max(100),
  goal: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  progression: z.string().trim().max(1000).nullable().optional(),
  isTemplate: z.boolean().optional(),
  days: z.array(daySchema).min(1, "Agregá al menos un día").max(14),
});

export type RoutineInput = z.input<typeof routineSchema>;

type Db = TenantDb | TenantTx;

async function validateRefs(db: Db, data: z.output<typeof routineSchema>) {
  const exerciseIds = [...new Set(data.days.flatMap((d) => d.items.map((i) => i.exerciseId)))];
  if (exerciseIds.length) {
    const found = await db.exercise.count({ where: { id: { in: exerciseIds } } });
    if (found !== exerciseIds.length) throw new ValidationError("Hay ejercicios inválidos en la rutina.");
  }
  if (data.memberId) {
    const member = await db.member.findUnique({ where: { id: data.memberId } });
    if (!member) throw new NotFoundError("Socio no encontrado.");
  }
  if (data.trainerId) {
    const trainer = await db.employee.findUnique({ where: { id: data.trainerId } });
    if (!trainer) throw new ValidationError("Entrenador inválido.");
  }
}

async function writeDays(tx: TenantTx, tenantId: string, routineId: string, days: z.output<typeof routineSchema>["days"]) {
  for (const [dayIndex, day] of days.entries()) {
    const created = await tx.routineDay.create({ data: { tenantId, routineId, name: day.name, order: dayIndex } });
    if (day.items.length) {
      await tx.routineItem.createMany({
        data: day.items.map((item, i) => ({
          tenantId,
          dayId: created.id,
          exerciseId: item.exerciseId,
          order: i,
          sets: item.sets ?? null,
          reps: item.reps || null,
          weight: item.weight || null,
          restSeconds: item.restSeconds ?? null,
          notes: item.notes || null,
        })),
      });
    }
  }
}

/** Foto de la rutina para la auditoría (versión anterior/nueva). */
async function snapshot(db: Db, routineId: string) {
  return db.routine.findUnique({
    where: { id: routineId },
    select: {
      name: true,
      goal: true,
      notes: true,
      progression: true,
      days: {
        orderBy: { order: "asc" },
        select: {
          name: true,
          items: { orderBy: { order: "asc" }, select: { exercise: { select: { name: true } }, sets: true, reps: true, weight: true, restSeconds: true, notes: true } },
        },
      },
    },
  });
}

export async function createRoutine(ctx: ServiceContext, input: RoutineInput) {
  assertCan(ctx, "routines.manage");
  const data = routineSchema.parse(input);
  if (!data.memberId && !data.isTemplate) throw new ValidationError("Elegí el socio o marcala como plantilla.");
  await validateRefs(ctx.db, data);
  const trainerId = data.trainerId ?? ctx.employeeId;
  return ctx.db.$transaction(async (tx) => {
    if (data.memberId) {
      await tx.routine.updateMany({
        where: { memberId: data.memberId, status: "ACTIVE" },
        data: { status: "ARCHIVED", archivedAt: new Date() },
      });
    }
    const routine = await tx.routine.create({
      data: {
        tenantId: ctx.tenantId,
        memberId: data.isTemplate ? null : (data.memberId ?? null),
        trainerId,
        name: data.name,
        goal: data.goal || null,
        notes: data.notes || null,
        progression: data.progression || null,
        isTemplate: !!data.isTemplate,
        startDate: data.isTemplate ? null : todayInTz(ctx.settings.timezone),
      },
    });
    await writeDays(tx, ctx.tenantId, routine.id, data.days);
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "routine.create",
      entity: "Routine",
      entityId: routine.id,
      after: await snapshot(tx, routine.id),
      ip: ctx.ip,
    });
    if (routine.memberId) {
      await tx.notification.create({
        data: { tenantId: ctx.tenantId, memberId: routine.memberId, kind: "routine", title: "Nueva rutina", body: `Tu entrenador te asignó la rutina "${routine.name}".` },
      });
    }
    return routine;
  });
}

export async function updateRoutine(ctx: ServiceContext, routineId: string, input: RoutineInput) {
  assertCan(ctx, "routines.manage");
  const data = routineSchema.parse(input);
  const routine = await ctx.db.routine.findUnique({ where: { id: routineId } });
  if (!routine) throw new NotFoundError("Rutina no encontrada.");
  if (routine.status === "ARCHIVED") throw new AppError("Las rutinas archivadas no se editan (son historial). Creá una nueva.");
  await validateRefs(ctx.db, { ...data, memberId: null });
  return ctx.db.$transaction(async (tx) => {
    const before = await snapshot(tx, routineId);
    await tx.routineDay.deleteMany({ where: { routineId } }); // los ítems se borran en cascada
    await tx.routine.update({
      where: { id: routineId },
      data: {
        name: data.name,
        goal: data.goal || null,
        notes: data.notes || null,
        progression: data.progression || null,
        ...(data.trainerId !== undefined ? { trainerId: data.trainerId } : {}),
      },
    });
    await writeDays(tx, ctx.tenantId, routineId, data.days);
    await audit(tx, ctx.tenantId, {
      userId: ctx.userId,
      action: "routine.update",
      entity: "Routine",
      entityId: routineId,
      before,
      after: await snapshot(tx, routineId),
      ip: ctx.ip,
    });
    if (routine.memberId) {
      await tx.notification.create({
        data: { tenantId: ctx.tenantId, memberId: routine.memberId, kind: "routine", title: "Rutina actualizada", body: `Tu entrenador actualizó la rutina "${data.name}".` },
      });
    }
  });
}

export async function archiveRoutine(ctx: ServiceContext, routineId: string) {
  assertCan(ctx, "routines.manage");
  const routine = await ctx.db.routine.findUnique({ where: { id: routineId } });
  if (!routine) throw new NotFoundError("Rutina no encontrada.");
  if (routine.status === "ARCHIVED") return;
  await ctx.db.$transaction(async (tx) => {
    await tx.routine.update({ where: { id: routineId }, data: { status: "ARCHIVED", archivedAt: new Date() } });
    await audit(tx, ctx.tenantId, { userId: ctx.userId, action: "routine.archive", entity: "Routine", entityId: routineId, ip: ctx.ip });
  });
}

/** Asigna una plantilla a un socio (crea una copia independiente). */
export async function assignTemplate(ctx: ServiceContext, templateId: string, memberId: string) {
  const template = await ctx.db.routine.findUnique({
    where: { id: templateId },
    include: { days: { orderBy: { order: "asc" }, include: { items: { orderBy: { order: "asc" } } } } },
  });
  if (!template || !template.isTemplate) throw new NotFoundError("Plantilla no encontrada.");
  return createRoutine(ctx, {
    memberId,
    name: template.name,
    goal: template.goal,
    notes: template.notes,
    progression: template.progression,
    days: template.days.map((d) => ({
      name: d.name,
      items: d.items.map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps, weight: i.weight, restSeconds: i.restSeconds, notes: i.notes })),
    })),
  });
}

export const routineInclude = {
  trainer: { select: { firstName: true, lastName: true } },
  days: {
    orderBy: { order: "asc" as const },
    include: { items: { orderBy: { order: "asc" as const }, include: { exercise: { select: { name: true, muscleGroup: true } } } } },
  },
};

export async function getActiveRoutine(db: Db, memberId: string) {
  return db.routine.findFirst({ where: { memberId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, include: routineInclude });
}

// ─────────────────────────────────────────────────────────────
// Biblioteca de ejercicios
// ─────────────────────────────────────────────────────────────

export const exerciseSchema = z.object({
  name: z.string().trim().min(2, "Requerido").max(80),
  muscleGroup: z.string().trim().max(40).optional().transform((v) => v || null),
  description: z.string().trim().max(500).optional().transform((v) => v || null),
});

export async function createExercise(ctx: ServiceContext, input: z.input<typeof exerciseSchema>) {
  assertCan(ctx, "routines.manage");
  const data = exerciseSchema.parse(input);
  const exists = await ctx.db.exercise.findFirst({ where: { name: { equals: data.name, mode: "insensitive" } } });
  if (exists) throw new ValidationError("Ya existe un ejercicio con ese nombre.", { name: ["Repetido"] });
  return ctx.db.exercise.create({ data: { tenantId: ctx.tenantId, ...data } });
}

export async function setExerciseActive(ctx: ServiceContext, exerciseId: string, active: boolean) {
  assertCan(ctx, "routines.manage");
  await ctx.db.exercise.update({ where: { id: exerciseId }, data: { active } });
}
