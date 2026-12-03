"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { runAction, type ActionState } from "@/server/actions";
import { authenticate, createAuthToken, setPasswordWithToken } from "@/server/auth/service";
import { createSession, deleteSession, listAccessOptions, SESSION_COOKIE, setSessionContext, type AccessOption } from "@/server/auth/session";
import { clientIp, getSession } from "@/server/auth/guards";
import { rawDb } from "@/server/db/raw";
import { appUrl, isEmailConfigured, sendEmail } from "@/server/email";
import { AppError } from "@/server/errors";

const COOKIE_BASE = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

async function setSessionCookie(token: string, maxAgeDays: number) {
  (await cookies()).set(SESSION_COOKIE, token, { ...COOKIE_BASE, maxAge: maxAgeDays * 24 * 60 * 60 });
}

export function homeFor(option: AccessOption): string {
  return option.kind === "PLATFORM" ? "/plataforma" : option.kind === "STAFF" ? "/admin" : "/socio";
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let destination = "/ingresar";
  const result = await runAction(async () => {
    const ip = await clientIp();
    const user = await authenticate({ email: String(formData.get("email") ?? ""), password: String(formData.get("password") ?? "") }, ip);
    const options = await listAccessOptions(user.id);
    if (options.length === 0) throw new AppError("Tu usuario no tiene accesos activos. Consultá con tu gimnasio.");
    const single = options.length === 1 ? options[0] : null;
    const { token } = await createSession(user.id, {
      context: single?.kind ?? null,
      tenantId: single && single.kind !== "PLATFORM" ? single.tenantId : null,
      ip,
      userAgent: (await headers()).get("user-agent"),
    });
    await setSessionCookie(token, single?.kind === "MEMBER" ? 60 : 14);
    if (single) destination = homeFor(single);
  });
  if (result.status === "error") return result;
  redirect(destination);
}

/** Elige el contexto (plataforma, gimnasio o portal) cuando la persona tiene varios. */
export async function chooseAccessAction(formData: FormData) {
  const session = await getSession();
  if (!session) redirect("/login");
  const kind = String(formData.get("kind"));
  const tenantId = String(formData.get("tenantId") ?? "") || null;
  const options = await listAccessOptions(session.userId);
  const option = options.find((o) => o.kind === kind && (o.kind === "PLATFORM" || o.tenantId === tenantId));
  if (!option) redirect("/ingresar");
  await setSessionContext(session.id, option.kind, option.kind === "PLATFORM" ? null : option.tenantId);
  redirect(homeFor(option));
}

export async function logoutAction() {
  const store = await cookies();
  await deleteSession(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function activateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const password = String(formData.get("password") ?? "");
    if (password !== String(formData.get("confirm") ?? "")) {
      return { status: "error", message: "Las contraseñas no coinciden.", fieldErrors: { confirm: ["No coincide"] } };
    }
    await setPasswordWithToken(String(formData.get("token") ?? ""), password, formData.get("terms") === "on");
  });
  if (result.status !== "success") return result;
  redirect("/login?activada=1");
}

export async function requestResetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return runAction(async () => {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const user = email ? await rawDb.user.findUnique({ where: { email } }) : null;
    // Siempre la misma respuesta: no se revela si el email existe.
    if (user && !user.disabled && user.passwordHash) {
      const token = await createAuthToken(user.id, "PASSWORD_RESET");
      await sendEmail({
        to: user.email,
        subject: "Recuperá tu contraseña",
        text: `Para elegir una nueva contraseña entrá a: ${appUrl(`/recuperar/${token}`)}\n\nEl enlace vence en 2 horas. Si no lo pediste, ignorá este mensaje.`,
      });
    }
    return {
      status: "success",
      message: isEmailConfigured()
        ? "Si el email está registrado, te enviamos un enlace para recuperar la contraseña."
        : "Si el email está registrado, se generó un enlace de recuperación. (El envío de emails todavía no está configurado: pedile el enlace al administrador.)",
    };
  });
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await runAction(async () => {
    const password = String(formData.get("password") ?? "");
    if (password !== String(formData.get("confirm") ?? "")) {
      return { status: "error", message: "Las contraseñas no coinciden.", fieldErrors: { confirm: ["No coincide"] } };
    }
    await setPasswordWithToken(String(formData.get("token") ?? ""), password, false);
  });
  if (result.status !== "success") return result;
  redirect("/login?recuperada=1");
}
