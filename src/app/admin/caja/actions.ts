"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/server/auth/guards";
import { formToObject, runAction, type ActionState } from "@/server/actions";
import { addCashMovement, closeCash, createExpense, openCash, voidExpense } from "@/server/modules/cash/service";
import { formatMoney } from "@/lib/money";

export async function openCashAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("cash.operate");
    await openCash(ctx, { openingAmount: String(formData.get("openingAmount") ?? ""), notes: String(formData.get("notes") ?? "") });
    revalidatePath("/admin/caja");
    return { status: "success", message: "Caja abierta." };
  });
}

export async function closeCashAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("cash.operate");
    const { differenceCents } = await closeCash(ctx, { countedAmount: String(formData.get("countedAmount") ?? ""), notes: String(formData.get("notes") ?? "") });
    revalidatePath("/admin/caja");
    return {
      status: "success",
      message: differenceCents === 0 ? "Caja cerrada sin diferencias." : `Caja cerrada con una diferencia de ${formatMoney(differenceCents / 100, ctx.settings.currency)}.`,
    };
  });
}

export async function cashMovementAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("cash.operate");
    await addCashMovement(ctx, formToObject(formData));
    revalidatePath("/admin/caja");
    return { status: "success", message: "Movimiento registrado." };
  });
}

export async function createExpenseAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("expenses.manage");
    const data = formToObject<{ categoryId: string; amount: string; description: string; date?: string; paidFromCash?: string }>(formData);
    await createExpense(ctx, { ...data, paidFromCash: data.paidFromCash === "on" });
    revalidatePath("/admin/gastos");
    revalidatePath("/admin/caja");
    return { status: "success", message: "Gasto registrado." };
  });
}

export async function voidExpenseAction(expenseId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("expenses.manage");
    await voidExpense(ctx, expenseId, String(formData.get("reason") ?? ""));
    revalidatePath("/admin/gastos");
    return { status: "success", message: "Gasto anulado." };
  });
}
