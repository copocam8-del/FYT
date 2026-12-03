"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/server/auth/guards";
import { formToObject, runAction, type ActionState } from "@/server/actions";
import { ValidationError } from "@/server/errors";
import { saveExpenseCategory, savePaymentMethod, setLogo, setModules, updateIdentity, updateRules } from "@/server/modules/settings/service";

const done = (message: string): ActionState => {
  revalidatePath("/", "layout");
  return { status: "success", message };
};

export async function identityAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    await updateIdentity(ctx, formToObject(formData));
    return done("Datos guardados.");
  });
}

export async function logoAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    if (formData.get("remove") === "1") {
      await setLogo(ctx, null);
      return done("Logo quitado.");
    }
    const file = formData.get("logo");
    if (!(file instanceof Blob) || file.size === 0) throw new ValidationError("Elegí una imagen.", { logo: ["Requerido"] });
    await setLogo(ctx, Buffer.from(await file.arrayBuffer()));
    return done("Logo actualizado.");
  });
}

export async function rulesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    const data = formToObject<Record<string, string>>(formData);
    await updateRules(ctx, {
      debtBlockAfterDays: data.debtBlockAfterDays,
      expiredAccessPolicy: data.expiredAccessPolicy as "ALLOW",
      frozenAccessPolicy: (data.frozenAccessPolicy ?? ctx.settings.frozenAccessPolicy) as "ALLOW",
      dueSoonDays: data.dueSoonDays,
      inactivityDays: data.inactivityDays,
      maxCapacity: data.maxCapacity ?? (ctx.settings.maxCapacity ? String(ctx.settings.maxCapacity) : ""),
      defaultGraceDays: data.defaultGraceDays,
      autoLateFee: data.autoLateFee === "on",
      memberCanSeePhoto: data.memberCanSeePhoto === "on",
      qrBiometricRequired: data.qrBiometricRequired === "on",
      printedCredentialEnabled: data.printedCredentialEnabled === "on",
      freezeMaxDaysPerYear: data.freezeMaxDaysPerYear ?? ctx.settings.freezeMaxDaysPerYear,
      freezeMinDays: data.freezeMinDays ?? ctx.settings.freezeMinDays,
      freezeConditions: data.freezeConditions ?? ctx.settings.freezeConditions ?? "",
    });
    return done("Reglas guardadas.");
  });
}

export async function modulesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    await setModules(ctx, formData.getAll("modules").map(String));
    return done("Módulos actualizados.");
  });
}

export async function paymentMethodAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    await savePaymentMethod(ctx, id, { name: String(formData.get("name") ?? ""), isCash: formData.get("isCash") === "on", active: id ? formData.get("active") === "on" : true });
    return done(id ? "Medio de pago guardado." : "Medio de pago agregado.");
  });
}

export async function expenseCategoryAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("settings.manage");
    await saveExpenseCategory(ctx, id, { name: String(formData.get("name") ?? ""), active: id ? formData.get("active") === "on" : true });
    return done(id ? "Categoría guardada." : "Categoría agregada.");
  });
}
