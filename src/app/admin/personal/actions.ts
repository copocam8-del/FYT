"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { formToObject, runAction, type ActionState } from "@/server/actions";
import { createEmployee, createRole, inviteEmployee, setEmployeeActive, updateEmployee, updateRole, type EmployeeInput } from "@/server/modules/staff/service";

export async function saveEmployeeAction(employeeId: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  let target = "";
  const result = await runAction(async () => {
    const ctx = await requireStaff("staff.manage");
    const input = formToObject<EmployeeInput>(formData);
    if (employeeId) {
      await updateEmployee(ctx, employeeId, input);
      revalidatePath(`/admin/personal/${employeeId}`);
      return { status: "success", message: "Datos guardados." };
    }
    const e = await createEmployee(ctx, input);
    target = `/admin/personal/${e.id}`;
    return { status: "success", message: "Empleado creado." };
  });
  if (target) redirect(target);
  return result;
}

export async function setEmployeeActiveAction(employeeId: string, active: boolean): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("staff.manage");
    await setEmployeeActive(ctx, employeeId, active);
    revalidatePath("/admin/personal");
    return { status: "success", message: active ? "Empleado reactivado." : "Empleado desactivado." };
  });
}

export async function inviteEmployeeAction(employeeId: string): Promise<ActionState<{ link: string; emailSent: boolean }>> {
  return runAction(async () => {
    const ctx = await requireStaff("staff.manage");
    const res = await inviteEmployee(ctx, employeeId);
    return { status: "success", message: res.alreadyHadAccount ? "Acceso habilitado (ya tenía cuenta)." : "Invitación creada.", data: res };
  });
}

export async function saveRoleAction(roleId: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("staff.manage");
    const input = { name: String(formData.get("name") ?? ""), permissions: formData.getAll("permissions").map(String) };
    if (roleId) await updateRole(ctx, roleId, input);
    else await createRole(ctx, input);
    revalidatePath("/admin/personal/roles");
    return { status: "success", message: roleId ? "Rol actualizado." : "Rol creado." };
  });
}
