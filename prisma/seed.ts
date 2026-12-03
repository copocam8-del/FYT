/**
 * Datos de ejemplo: dos gimnasios independientes para demostrar el aislamiento multitenant.
 * Uso: npm run db:seed   (BORRA todos los datos de la base de desarrollo antes de cargar).
 *
 * Usuarios (contraseña para todos: Demo1234):
 *   admin@fyt.app               → administración de la plataforma
 *   dueno@ironclub.test         → dueño de "Iron Club"
 *   recepcion@ironclub.test     → recepcionista de "Iron Club"
 *   profe@ironclub.test         → entrenador de "Iron Club"
 *   dueno@titangym.test         → dueño de "Titán Gym"
 *   socio@ironclub.test         → socio de Iron Club y también de Titán Gym (elige al entrar)
 */
import "dotenv/config";
import { rawDb } from "../src/server/db/raw";
import { provisionTenant } from "../src/server/modules/platform/tenants";
import { loadStaffContext, type ServiceContext } from "../src/server/context";
import { hashPassword } from "../src/server/auth/crypto";
import { createMember } from "../src/server/modules/members/service";
import { createPlan } from "../src/server/modules/billing/plans";
import { assignMembership } from "../src/server/modules/billing/memberships";
import { createManualCharge, registerPayment } from "../src/server/modules/billing/ledger";
import { createExpense, openCash } from "../src/server/modules/cash/service";
import { createRoutine } from "../src/server/modules/routines/service";
import { addDays, addMonths, startOfDayInTz, todayInTz, toInputDate } from "../src/lib/dates";

const PASSWORD = "Demo1234";

const FIRST = ["Lucía", "Martín", "Sofía", "Mateo", "Valentina", "Benjamín", "Camila", "Joaquín", "Julieta", "Tomás", "Agustina", "Santiago", "Milagros", "Facundo", "Florencia", "Nicolás", "Carolina", "Franco", "Micaela", "Gonzalo", "Rocío", "Lautaro", "Paula", "Ignacio", "Brenda", "Diego", "Antonella", "Emiliano", "Victoria", "Ramiro"];
const LAST = ["González", "Rodríguez", "Gómez", "Fernández", "López", "Díaz", "Martínez", "Pérez", "García", "Sánchez", "Romero", "Sosa", "Torres", "Álvarez", "Ruiz", "Ramírez", "Flores", "Benítez", "Acosta", "Medina", "Herrera", "Suárez", "Aguirre", "Giménez", "Gutiérrez", "Pereyra", "Molina", "Castro", "Ortiz", "Silva"];

// Generador pseudoaleatorio determinístico: el seed da siempre los mismos datos.
let s = 42;
function rand() {
  s = (s * 1664525 + 1013904223) % 4294967296;
  return s / 4294967296;
}
const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

async function wipe() {
  const rows = await rawDb.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length) await rawDb.$executeRawUnsafe(`TRUNCATE TABLE ${rows.map((r) => `"public"."${r.tablename}"`).join(", ")} CASCADE`);
}

async function staffUser(ctx: ServiceContext, roleKey: string, email: string, firstName: string, lastName: string) {
  const role = await rawDb.role.findFirstOrThrow({ where: { tenantId: ctx.tenantId, key: roleKey } });
  const user = await rawDb.user.create({ data: { email, name: `${firstName} ${lastName}`, passwordHash: await hashPassword(PASSWORD), termsAcceptedAt: new Date() } });
  return rawDb.employee.create({
    data: { tenantId: ctx.tenantId, userId: user.id, roleId: role.id, firstName, lastName, email, position: role.name, hireDate: new Date(Date.UTC(2024, 2, 1)) },
  });
}

async function seedGym(opts: {
  name: string;
  slug: string;
  ownerEmail: string;
  ownerFirst: string;
  ownerLast: string;
  members: number;
  color: string;
  modules: string[];
}) {
  const { tenant, user } = await provisionTenant({
    name: opts.name,
    slug: opts.slug,
    ownerFirstName: opts.ownerFirst,
    ownerLastName: opts.ownerLast,
    ownerEmail: opts.ownerEmail,
    ownerPassword: PASSWORD,
    modules: opts.modules,
  });
  await rawDb.user.update({ where: { id: user.id }, data: { termsAcceptedAt: new Date() } });
  await rawDb.tenantSettings.update({
    where: { tenantId: tenant.id },
    data: {
      primaryColor: opts.color,
      phone: "011 4555-1234",
      whatsapp: "5491155551234",
      email: `hola@${opts.slug}.test`,
      address: "Av. Siempreviva 742, CABA",
      openingHours: "Lunes a viernes 7 a 23 h · Sábados 9 a 18 h",
      googleReviewUrl: "https://maps.google.com",
      maxCapacity: 60,
    },
  });
  const ctx = (await loadStaffContext(user.id, tenant.id))!;
  const tz = ctx.settings.timezone;
  const today = todayInTz(tz);

  const monthly = await createPlan(ctx, { name: "Musculación mensual", priceCents: "35.000", durationValue: 1, durationUnit: "MONTH", graceDays: 5, lateFeeCents: "3.500" });
  const quincena = await createPlan(ctx, { name: "Quincenal", priceCents: "20.000", durationValue: 2, durationUnit: "WEEK", graceDays: 2 });
  const quarterly = await createPlan(ctx, { name: "Trimestral", priceCents: "90.000", durationValue: 3, durationUnit: "MONTH", graceDays: 7 });
  await createPlan(ctx, { name: "Pase diario", priceCents: "5.000", durationValue: 1, durationUnit: "DAY" });
  if (opts.modules.includes("TRIALS")) {
    await createPlan(ctx, { name: "Clase de prueba", priceCents: "0", durationValue: 1, durationUnit: "DAY", isTrial: true });
  }

  const methods = await ctx.db.paymentMethod.findMany();
  const cash = methods.find((m) => m.isCash)!;
  const transfer = methods.find((m) => m.name === "Transferencia")!;
  const mp = methods.find((m) => m.name === "Mercado Pago")!;

  // Caja de hoy abierta (para poder cobrar en efectivo)
  await openCash(ctx, { openingAmount: "20.000" });

  const memberIds: string[] = [];
  for (let i = 0; i < opts.members; i++) {
    const first = pick(FIRST);
    const last = pick(LAST);
    const dni = String(28_000_000 + Math.floor(rand() * 17_000_000));
    const joinedDaysAgo = Math.floor(rand() * 400);
    const member = await createMember(ctx, {
      firstName: first,
      lastName: last,
      dni,
      email: `${first}.${last}.${i}@mail.test`.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""),
      phone: `11 ${5000 + i}-${1000 + Math.floor(rand() * 8999)}`,
      birthDate: toInputDate(new Date(Date.UTC(1975 + Math.floor(rand() * 30), Math.floor(rand() * 12), 1 + Math.floor(rand() * 27)))),
      joinedAt: toInputDate(addDays(today, -joinedDaysAgo)),
    }).catch(() => null);
    if (!member) continue;
    memberIds.push(member.id);

    // Perfil del socio: al día / debe / vencido / próximo a vencer / sin plan
    const profile = rand();
    const plan = rand() < 0.75 ? monthly : rand() < 0.5 ? quincena : quarterly;
    if (profile < 0.08) continue; // sin membresía
    let start: Date;
    if (profile < 0.2) start = addDays(today, -55); // vencido
    else if (profile < 0.32) start = addDays(today, -27); // vence pronto
    else start = addDays(today, -Math.floor(rand() * 20));

    // Una membresía anterior pagada (historial)
    const prevStart = plan.durationUnit === "MONTH" ? addMonths(start, -plan.durationValue) : addDays(start, -7 * plan.durationValue);
    await assignMembership(ctx, { memberId: member.id, planId: plan.id, startDate: toInputDate(prevStart) });
    await registerPayment(ctx, { memberId: member.id, amountCents: Math.round(Number(plan.price) * 100), methodId: pick([transfer, mp]).id });
    await assignMembership(ctx, { memberId: member.id, planId: plan.id, startDate: toInputDate(start) });

    const debtor = profile >= 0.32 && profile < 0.45;
    if (!debtor) {
      const partial = rand() < 0.1;
      const amount = Math.round(Number(plan.price) * 100 * (partial ? 0.5 : 1));
      const method = rand() < 0.45 ? cash : pick([transfer, mp]);
      await registerPayment(ctx, { memberId: member.id, amountCents: amount, methodId: method.id });
    }
    if (rand() < 0.12) {
      await createManualCharge(ctx, { memberId: member.id, description: pick(["Proteína 1kg", "Remera del gym", "Shaker", "Toalla"]), amountCents: pick([1_000_000, 1_500_000, 450_000]) });
    }
  }

  // Fechar los pagos en el último mes (los servicios los registran "ahora").
  // Cada pago se fecha entre 0 y 3 días después del inicio de la membresía que cancela.
  const payments = await ctx.db.payment.findMany({
    orderBy: { createdAt: "asc" },
    include: { allocations: { take: 1, include: { charge: { include: { membership: { select: { startDate: true } } } } } } },
  });
  for (const p of payments) {
    const start = p.allocations[0]?.charge.membership?.startDate ?? addDays(today, -Math.floor(rand() * 30));
    const paidAt = new Date(startOfDayInTz(addDays(start, Math.floor(rand() * 4)), tz).getTime() + (9 + Math.floor(rand() * 12)) * 3_600_000);
    if (paidAt < new Date()) await rawDb.payment.update({ where: { id: p.id }, data: { paidAt } });
  }
  // Los cargos de membresía se fechan al inicio de su membresía (para que la cuenta corriente sea coherente).
  const charges = await ctx.db.charge.findMany({ where: { membershipId: { not: null } }, include: { membership: { select: { startDate: true } } } });
  for (const c of charges) {
    const createdAt = startOfDayInTz(c.membership!.startDate, tz);
    if (createdAt < new Date()) await rawDb.charge.update({ where: { id: c.id }, data: { createdAt } });
  }

  // Asistencias de los últimos 45 días con horarios realistas (picos 8-10 y 18-21 h).
  const hours = [7, 8, 8, 9, 9, 10, 11, 12, 13, 17, 18, 18, 19, 19, 19, 20, 20, 21, 22];
  const logs: { tenantId: string; memberId: string; checkInAt: Date; checkOutAt: Date; method: "QR" | "SEARCH"; result: "ALLOWED" }[] = [];
  for (let d = 45; d >= 1; d--) {
    const day = addDays(today, -d);
    if (day.getUTCDay() === 0) continue; // domingos cerrado
    for (const memberId of memberIds) {
      if (rand() < 0.38) {
        const hour = pick(hours);
        const checkInAt = new Date(startOfDayInTz(day, tz).getTime() + hour * 3_600_000 + Math.floor(rand() * 59) * 60_000);
        logs.push({ tenantId: tenant.id, memberId, checkInAt, checkOutAt: new Date(checkInAt.getTime() + (50 + Math.floor(rand() * 60)) * 60_000), method: rand() < 0.85 ? "QR" : "SEARCH", result: "ALLOWED" });
      }
    }
  }
  await rawDb.accessLog.createMany({ data: logs });

  // Gastos del mes
  const cats = await ctx.db.expenseCategory.findMany();
  const cat = (n: string) => cats.find((c) => c.name === n)!.id;
  await createExpense(ctx, { categoryId: cat("Alquiler"), amount: "450.000", date: toInputDate(addDays(today, -20)), description: "Alquiler del local" });
  await createExpense(ctx, { categoryId: cat("Servicios"), amount: "68.500", date: toInputDate(addDays(today, -12)), description: "Luz" });
  await createExpense(ctx, { categoryId: cat("Servicios"), amount: "21.000", date: toInputDate(addDays(today, -10)), description: "Internet" });
  await createExpense(ctx, { categoryId: cat("Mantenimiento"), amount: "15.000", description: "Lubricación de máquinas", paidFromCash: true });
  await createExpense(ctx, { categoryId: cat("Sueldos"), amount: "380.000", date: toInputDate(addDays(today, -5)), description: "Sueldo recepción" });

  return { ctx, tenant, memberIds, monthly };
}

async function main() {
  console.log("Borrando datos…");
  await wipe();

  await rawDb.user.create({
    data: { email: "admin@fyt.app", name: "Administrador FYT", passwordHash: await hashPassword(PASSWORD), isPlatformAdmin: true, termsAcceptedAt: new Date() },
  });

  console.log("Gimnasio 1: Iron Club…");
  const iron = await seedGym({
    name: "Iron Club",
    slug: "iron-club",
    ownerEmail: "dueno@ironclub.test",
    ownerFirst: "Carlos",
    ownerLast: "Benítez",
    members: 48,
    color: "#00E5FF",
    modules: ["EXIT_TRACKING", "CAPACITY", "MEMBERSHIP_FREEZE", "TRIALS"],
  });
  await staffUser(iron.ctx, "reception", "recepcion@ironclub.test", "Laura", "Méndez");
  const trainer = await staffUser(iron.ctx, "trainer", "profe@ironclub.test", "Diego", "Paz");

  console.log("Gimnasio 2: Titán Gym…");
  const titan = await seedGym({
    name: "Titán Gym",
    slug: "titan-gym",
    ownerEmail: "dueno@titangym.test",
    ownerFirst: "Marina",
    ownerLast: "Quiroga",
    members: 22,
    color: "#FF3D71",
    modules: [],
  });

  // Socio con portal en ambos gimnasios (la misma persona, dos gimnasios independientes)
  const socioUser = await rawDb.user.create({
    data: { email: "socio@ironclub.test", name: "Julián Ferreyra", passwordHash: await hashPassword(PASSWORD), termsAcceptedAt: new Date() },
  });
  for (const gym of [iron, titan]) {
    const m = await createMember(gym.ctx, { firstName: "Julián", lastName: "Ferreyra", dni: "35123456", email: "socio@ironclub.test", phone: "11 6123-4567" });
    await rawDb.member.update({ where: { id: m.id }, data: { userId: socioUser.id, portalStatus: "ACTIVE" } });
    const today = todayInTz(gym.ctx.settings.timezone);
    await assignMembership(gym.ctx, { memberId: m.id, planId: gym.monthly.id, startDate: toInputDate(addDays(today, -12)) });
    const method = await gym.ctx.db.paymentMethod.findFirstOrThrow({ where: { name: "Transferencia" } });
    await registerPayment(gym.ctx, { memberId: m.id, amountCents: 3_500_000, methodId: method.id });
    if (gym === iron) {
      const exercises = await gym.ctx.db.exercise.findMany();
      const ex = (name: string) => exercises.find((e) => e.name === name)!.id;
      await createRoutine(gym.ctx, {
        memberId: m.id,
        trainerId: trainer.id,
        name: "Hipertrofia — fase 1",
        goal: "Ganar masa muscular",
        notes: "Calentar 10 minutos en cinta antes de empezar.",
        progression: "Subir 2,5 kg cuando completes todas las series.",
        days: [
          {
            name: "Día 1 — Pecho y tríceps",
            items: [
              { exerciseId: ex("Press de banca plano"), sets: 4, reps: "10", weight: "40 kg", restSeconds: 90 },
              { exerciseId: ex("Press de banca inclinado"), sets: 3, reps: "12", weight: "30 kg", restSeconds: 90 },
              { exerciseId: ex("Aperturas con mancuernas"), sets: 3, reps: "12", weight: "12 kg", restSeconds: 60 },
              { exerciseId: ex("Extensión de tríceps en polea"), sets: 3, reps: "15", weight: "20 kg", restSeconds: 60 },
            ],
          },
          {
            name: "Día 2 — Espalda y bíceps",
            items: [
              { exerciseId: ex("Dominadas"), sets: 4, reps: "8", weight: "Peso corporal", restSeconds: 120 },
              { exerciseId: ex("Remo con barra"), sets: 4, reps: "10", weight: "35 kg", restSeconds: 90 },
              { exerciseId: ex("Jalón al pecho"), sets: 3, reps: "12", weight: "45 kg", restSeconds: 60 },
              { exerciseId: ex("Curl de bíceps con barra"), sets: 3, reps: "12", weight: "20 kg", restSeconds: 60 },
            ],
          },
          {
            name: "Día 3 — Piernas",
            items: [
              { exerciseId: ex("Sentadilla"), sets: 4, reps: "8-10", weight: "60 kg", restSeconds: 120, notes: "Profundidad paralela" },
              { exerciseId: ex("Prensa 45°"), sets: 4, reps: "12", weight: "120 kg", restSeconds: 90 },
              { exerciseId: ex("Camilla de isquiotibiales"), sets: 3, reps: "12", weight: "30 kg", restSeconds: 60 },
              { exerciseId: ex("Elevación de talones"), sets: 4, reps: "15", weight: "40 kg", restSeconds: 45 },
            ],
          },
        ],
      });
      await rawDb.notification.create({
        data: { tenantId: gym.tenant.id, memberId: m.id, kind: "announcement", title: "¡Nuevo horario de verano!", body: "Desde el lunes abrimos a las 6:30 h. ¡Te esperamos!" },
      });
    }
  }

  console.log("\nListo. Usuarios de prueba (contraseña: Demo1234):");
  console.log("  admin@fyt.app · dueno@ironclub.test · recepcion@ironclub.test · profe@ironclub.test · dueno@titangym.test · socio@ironclub.test");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => rawDb.$disconnect());
