"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { formToObject, runAction, type ActionState } from "@/server/actions";
import {
  createMember,
  deactivateMember,
  inviteMemberToPortal,
  reactivateMember,
  regenerateQr,
  setMemberPhoto,
  updateMember,
} from "@/server/modules/members/service";
import { assignMembership, cancelMembership, freezeMembership } from "@/server/modules/billing/memberships";
import { applyLateFee, createManualCharge, registerPayment, voidCharge, voidPayment } from "@/server/modules/billing/ledger";
import { ValidationError } from "@/server/errors";
import { parseMoneyInput } from "@/lib/money";

function memberPath(id: string) {
  return `/admin/socios/${id}`;
}

export async function createMemberAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let id = "";
  const result = await runAction(async () => {
    const ctx = await requireStaff("members.manage");
    const member = await createMember(ctx, formToObject(formData));
    id = member.id;
  });
  if (result.status !== "success") return result;
  redirect(`${memberPath(id)}?nuevo=1`);
}

export async function updateMemberAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const ctx = await requireStaff("members.manage");
    await updateMember(ctx, memberId, formToObject(formData));
  });
  if (result.status !== "success") return result;
  redirect(memberPath(memberId));
}

export async function uploadPhotoAction(memberId: string, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("members.photo");
    const file = formData.get("photo");
    if (!(file instanceof Blob) || file.size === 0) throw new ValidationError("No se recibió la foto.");
    await setMemberPhoto(ctx, memberId, Buffer.from(await file.arrayBuffer()));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Foto actualizada." };
  });
}

export async function deactivateMemberAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("members.manage");
    await deactivateMember(ctx, memberId, String(formData.get("reason") ?? ""));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Socio dado de baja. Su historial se conserva." };
  });
}

export async function reactivateMemberAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("members.manage");
    await reactivateMember(ctx, memberId, String(formData.get("reason") ?? ""));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Socio reactivado." };
  });
}

export async function regenerateQrAction(memberId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("members.manage");
    await regenerateQr(ctx, memberId);
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Se generó un QR nuevo. El anterior ya no funciona." };
  });
}

export async function inviteMemberAction(memberId: string): Promise<ActionState<{ link: string; emailSent: boolean }>> {
  return runAction(async () => {
    const ctx = await requireStaff("members.portal");
    const res = await inviteMemberToPortal(ctx, memberId);
    revalidatePath(memberPath(memberId));
    return {
      status: "success",
      message: res.alreadyHadAccount ? "El socio ya tenía cuenta: le avisamos que ya puede ingresar." : "Invitación creada.",
      data: { link: res.link, emailSent: res.emailSent },
    };
  });
}

export async function assignMembershipAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("memberships.manage");
    const data = formToObject(formData);
    const collect = data.collect === "on";
    await assignMembership(ctx, {
      memberId,
      planId: data.planId,
      startDate: data.startDate,
      price: data.price,
      notes: data.notes,
      payAmount: collect ? data.payAmount : undefined,
      payMethodId: collect ? data.payMethodId : undefined,
    });
    revalidatePath(memberPath(memberId));
    return { status: "success", message: collect ? "Plan asignado y cobro registrado." : "Plan asignado. Quedó el cargo en la cuenta corriente." };
  });
}

export async function registerPaymentAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState<{ paymentId: string }>> {
  return runAction(async () => {
    const ctx = await requireStaff("payments.collect");
    const data = formToObject(formData);
    const cents = parseMoneyInput(data.amount);
    if (cents === null || cents <= 0) throw new ValidationError("Importe inválido.", { amount: ["Inválido"] });
    const payment = await registerPayment(ctx, { memberId, amountCents: cents, methodId: data.methodId, reference: data.reference, notes: data.notes });
    revalidatePath(memberPath(memberId));
    return { status: "success", message: `Pago registrado. Recibo #${payment.receiptNumber}.`, data: { paymentId: payment.id } };
  });
}

export async function manualChargeAction(memberId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("charges.manage");
    const data = formToObject(formData);
    const cents = parseMoneyInput(data.amount);
    if (cents === null || cents <= 0) throw new ValidationError("Importe inválido.", { amount: ["Inválido"] });
    await createManualCharge(ctx, { memberId, description: data.description, amountCents: cents, dueDate: data.dueDate });
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Cargo agregado a la cuenta corriente." };
  });
}

export async function voidPaymentAction(memberId: string, paymentId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("payments.void");
    await voidPayment(ctx, paymentId, String(formData.get("reason") ?? ""));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Pago anulado." };
  });
}

export async function voidChargeAction(memberId: string, chargeId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("payments.void");
    await voidCharge(ctx, chargeId, String(formData.get("reason") ?? ""));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Cargo anulado." };
  });
}

export async function lateFeeAction(memberId: string, chargeId: string): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("charges.manage");
    await applyLateFee(ctx, chargeId);
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Recargo aplicado." };
  });
}

export async function cancelMembershipAction(memberId: string, membershipId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("memberships.manage");
    await cancelMembership(ctx, membershipId, String(formData.get("reason") ?? ""), formData.get("voidCharges") === "on");
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Membresía cancelada." };
  });
}

export async function freezeMembershipAction(memberId: string, membershipId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const ctx = await requireStaff("memberships.manage");
    await freezeMembership(ctx, membershipId, formToObject(formData));
    revalidatePath(memberPath(memberId));
    return { status: "success", message: "Membresía congelada." };
  });
}
