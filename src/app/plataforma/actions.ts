"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/server/auth/guards";
import { runAction, type ActionState } from "@/server/actions";
import { createTenantFromPlatform, setTenantModulesFromPlatform, setTenantStatus } from "@/server/modules/platform/tenants";

export async function createTenantAction(_prev: ActionState<{ link: string; emailSent: boolean; id: string }>, formData: FormData): Promise<ActionState<{ link: string; emailSent: boolean; id: string }>> {
  return runAction(async () => {
    const admin = await requirePlatformAdmin();
    const res = await createTenantFromPlatform(admin.userId, {
      name: String(formData.get("name") ?? ""),
      slug: String(formData.get("slug") ?? ""),
      ownerFirstName: String(formData.get("ownerFirstName") ?? ""),
      ownerLastName: String(formData.get("ownerLastName") ?? ""),
      ownerEmail: String(formData.get("ownerEmail") ?? ""),
      modules: formData.getAll("modules").map(String),
    });
    revalidatePath("/plataforma");
    return { status: "success", message: `Gimnasio “${res.tenant.name}” creado.`, data: { link: res.link, emailSent: res.emailSent, id: res.tenant.id } };
  });
}

export async function setTenantStatusAction(tenantId: string, status: "ACTIVE" | "SUSPENDED"): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requirePlatformAdmin();
    await setTenantStatus(admin.userId, tenantId, status);
    revalidatePath("/plataforma");
    return { status: "success", message: status === "SUSPENDED" ? "Gimnasio suspendido." : "Gimnasio reactivado." };
  });
}

export async function setTenantModulesAction(tenantId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const admin = await requirePlatformAdmin();
    await setTenantModulesFromPlatform(admin.userId, tenantId, formData.getAll("modules").map(String));
    revalidatePath(`/plataforma/${tenantId}`);
    return { status: "success", message: "Módulos actualizados." };
  });
}
