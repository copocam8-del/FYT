"use server";

import { requireStaff } from "@/server/auth/guards";
import { runAction, type ActionState } from "@/server/actions";
import { checkIn, checkOut, correctCheckOut, findMemberByQr, overrideDenied, type CheckInCard } from "@/server/modules/access/service";
import { searchMembers } from "@/server/modules/members/service";
import { ValidationError } from "@/server/errors";
import { parseLocalDateTime } from "@/lib/dates";

export async function scanAction(raw: string): Promise<ActionState<CheckInCard>> {
  return runAction(async () => {
    const ctx = await requireStaff("access.checkin");
    const member = await findMemberByQr(ctx, raw);
    return { status: "success", data: await checkIn(ctx, member.id, "QR") };
  });
}

export async function checkInMemberAction(memberId: string): Promise<ActionState<CheckInCard>> {
  return runAction(async () => {
    const ctx = await requireStaff("access.checkin");
    return { status: "success", data: await checkIn(ctx, memberId, "SEARCH") };
  });
}

export type SearchResult = { id: string; name: string; dni: string; number: number; photoId: string | null; inactive: boolean };

export async function searchAction(q: string): Promise<SearchResult[]> {
  const ctx = await requireStaff("access.checkin");
  const rows = await searchMembers(ctx, q.slice(0, 60));
  return rows.map((m) => ({ id: m.id, name: `${m.lastName}, ${m.firstName}`, dni: m.dni, number: m.number, photoId: m.photoId, inactive: m.status === "INACTIVE" }));
}

export async function overrideAction(logId: string, reason: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("access.correct");
    await overrideDenied(ctx, logId, reason);
    return { status: "success", message: "Ingreso autorizado." };
  });
}

export async function checkOutAction(logId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("access.checkin");
    await checkOut(ctx, logId);
    return { status: "success" };
  });
}

export async function correctCheckOutAction(logId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("access.correct");
    const raw = String(formData.get("checkOutAt") ?? "");
    const when = parseLocalDateTime(raw, ctx.settings.timezone);
    if (!when) throw new ValidationError("Fecha y hora inválidas.", { checkOutAt: ["Inválida"] });
    await correctCheckOut(ctx, logId, { checkOutAt: when, reason: String(formData.get("reason") ?? "") });
    return { status: "success", message: "Salida corregida." };
  });
}
