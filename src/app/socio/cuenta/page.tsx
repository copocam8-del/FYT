import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, LogOut, MapPin, MessageCircle, Phone, Star } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { listAccessOptions } from "@/server/auth/session";
import { logoutAction } from "@/app/(auth)/actions";
import { changePasswordAction } from "@/app/(auth)/account-actions";
import { PortalCard, PortalTitle } from "@/components/portal/section";
import { ChangePasswordForm } from "@/components/portal/password-form";
import { PasskeySettings } from "@/components/portal/passkey-settings";
import { countPasskeys } from "@/server/modules/portal/qr-unlock";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function MemberAccountPage() {
  const ctx = await requireMember();
  const [member, options] = await Promise.all([
    ctx.db.member.findUniqueOrThrow({ where: { id: ctx.memberId }, select: { firstName: true, lastName: true, dni: true, email: true, phone: true, user: { select: { email: true } } } }),
    listAccessOptions(ctx.userId),
  ]);
  const passkeys = ctx.settings.qrBiometricRequired ? await countPasskeys(ctx.userId) : null;
  const s = ctx.settings;
  const wa = whatsappLink(s.whatsapp);
  return (
    <>
      <PortalTitle title="Mi cuenta" />
      <PortalCard title="Mis datos" className="mb-4">
        <dl className="divide-y divide-zinc-100 text-sm">
          <Row label="Nombre" value={`${member.firstName} ${member.lastName}`} />
          <Row label="DNI" value={member.dni} />
          <Row label="Usuario" value={member.user?.email ?? "—"} />
          <Row label="Teléfono" value={member.phone ?? "—"} />
        </dl>
        <p className="px-4 pb-3 text-xs text-zinc-500">Si algún dato está mal, avisá en recepción.</p>
      </PortalCard>

      <PortalCard title="El gimnasio" className="mb-4">
        <ul className="divide-y divide-zinc-100 text-sm">
          {wa && (
            <li>
              <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3">
                <MessageCircle className="size-5 text-[#25D366]" /> WhatsApp
              </a>
            </li>
          )}
          {s.phone && (
            <li>
              <a href={`tel:${s.phone}`} className="flex items-center gap-3 px-4 py-3">
                <Phone className="size-5 text-zinc-500" /> {s.phone}
              </a>
            </li>
          )}
          {s.address && (
            <li className="flex items-center gap-3 px-4 py-3">
              <MapPin className="size-5 text-zinc-500" /> {s.address}
            </li>
          )}
          {s.openingHours && <li className="whitespace-pre-line px-4 py-3 text-zinc-600">{s.openingHours}</li>}
          {s.googleReviewUrl && (
            <li>
              <a href={s.googleReviewUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3">
                <Star className="size-5 text-amber-500" /> Dejanos tu reseña en Google
              </a>
            </li>
          )}
        </ul>
      </PortalCard>

      {passkeys !== null && (
        <PortalCard title="Huella / Face ID para el QR" className="mb-4">
          <PasskeySettings count={passkeys} />
        </PortalCard>
      )}

      <PortalCard title="Contraseña" className="mb-4">
        <div className="p-4">
          <ChangePasswordForm action={changePasswordAction} />
        </div>
      </PortalCard>

      <div className="space-y-2">
        {options.length > 1 && (
          <Link href="/ingresar" className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white py-3 text-sm font-semibold">
            <ArrowLeftRight className="size-4" /> Cambiar de gimnasio o cuenta
          </Link>
        )}
        <form action={logoutAction}>
          <button className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-red-600">
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </form>
        <p className="pt-2 text-center text-xs text-zinc-400">
          <Link href="/legal/terminos">Términos</Link> · <Link href="/legal/privacidad">Privacidad</Link>
        </p>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 px-4 py-2.5">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="truncate font-medium">{value}</dd>
    </div>
  );
}
