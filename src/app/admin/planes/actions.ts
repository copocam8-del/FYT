"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/server/auth/guards";
import { formToObject, runAction, type ActionState } from "@/server/actions";
import { createPlan, updatePlan, type PlanInput } from "@/server/modules/billing/plans";

function readPlan(formData: FormData): PlanInput {
  const data = formToObject<Record<string, string>>(formData);
  return {
    name: data.name,
    description: data.description,
    priceCents: data.price,
    durationValue: data.durationValue,
    durationUnit: data.durationUnit as PlanInput["durationUnit"],
    graceDays: data.graceDays || 0,
    lateFeeCents: data.lateFee,
    debtAccessPolicy: (data.debtAccessPolicy ?? "") as PlanInput["debtAccessPolicy"],
    conditions: data.conditions,
    isTrial: data.isTrial === "on",
    active: data.active === "on",
  };
}

export async function savePlanAction(planId: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("plans.manage");
    const input = readPlan(formData);
    if (planId) await updatePlan(ctx, planId, input);
    else await createPlan(ctx, input);
    revalidatePath("/admin/planes");
    return { status: "success", message: planId ? "Plan actualizado." : "Plan creado." };
  });
}
