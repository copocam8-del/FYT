"use server";

import { requireUser } from "@/server/auth/guards";
import { runAction, type ActionState } from "@/server/actions";
import { changePassword } from "@/server/auth/service";

/** Cambio de contraseña desde la sesión (panel o portal). */
export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const { user } = await requireUser();
    const next = String(formData.get("password") ?? "");
    if (next !== String(formData.get("confirm") ?? "")) return { status: "error", message: "Las contraseñas no coinciden.", fieldErrors: { confirm: ["No coincide"] } };
    await changePassword(user.id, String(formData.get("current") ?? ""), next);
    return { status: "success", message: "Contraseña actualizada." };
  });
}
