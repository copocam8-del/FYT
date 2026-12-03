"use server";

import { headers } from "next/headers";
import type { AuthenticationResponseJSON, PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { getSession, requireMember } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import {
  getQrCodes,
  passkeyAuthenticate,
  passkeyAuthenticationOptions,
  passkeyRegister,
  passkeyRegistrationOptions,
  removePasskeys,
  unlockWithPassword,
  type QrCodesResult,
} from "@/server/modules/portal/qr-unlock";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

async function who() {
  const member = await requireMember();
  const session = await getSession();
  if (!session) throw new AppError("Tu sesión venció. Volvé a ingresar.");
  return { sessionId: session.id, member };
}

async function origin() {
  return (await headers()).get("origin");
}

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code };
    throw e;
  }
}

export async function qrCodesAction(unlockToken: string | null): Promise<QrCodesResult> {
  return getQrCodes(await who(), unlockToken);
}

export async function unlockWithPasswordAction(password: string): Promise<Result<string>> {
  const w = await who();
  return run(() => unlockWithPassword(w, String(password ?? "").slice(0, 200)));
}

export async function passkeyRegistrationOptionsAction(): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  const w = await who();
  const o = await origin();
  return run(() => passkeyRegistrationOptions(w, o));
}

export async function passkeyRegisterAction(response: RegistrationResponseJSON): Promise<Result<string>> {
  const w = await who();
  const h = await headers();
  return run(() => passkeyRegister(w, response, h.get("origin"), h.get("user-agent")));
}

export async function passkeyAuthenticationOptionsAction(): Promise<Result<PublicKeyCredentialRequestOptionsJSON>> {
  const w = await who();
  const o = await origin();
  return run(() => passkeyAuthenticationOptions(w, o));
}

export async function passkeyAuthenticateAction(response: AuthenticationResponseJSON): Promise<Result<string>> {
  const w = await who();
  const o = await origin();
  return run(() => passkeyAuthenticate(w, response, o));
}

export async function removePasskeysAction(): Promise<Result<number>> {
  const w = await who();
  return run(() => removePasskeys(w.member.userId));
}
