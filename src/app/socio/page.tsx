import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, MessageCircle } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { getPortalHome } from "@/server/modules/portal/service";
import { hasPasskey } from "@/server/modules/portal/qr-unlock";
import { DynamicQr } from "@/components/portal/dynamic-qr";
import { Avatar } from "@/components/ui/avatar";
import { calendarDateInTz, formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Inicio" };

const STATUS_STYLE = {
  green: "bg-emerald-500 text-white",
  yellow: "bg-amber-400 text-zinc-900",
  red: "bg-red-600 text-white",
} as const;

export default async function MemberHome() {
  const ctx = await requireMember();
  const { member, status, account, lastVisit, notifications } = await getPortalHome(ctx);
  const passkey = ctx.settings.qrBiometricRequired ? await hasPasskey(ctx.userId) : false;
  const money = (c: number) => formatMoney(c / 100, ctx.settings.currency);
  const showPhoto = ctx.settings.memberCanSeePhoto && member.photoId;
  const wa = whatsappLink(ctx.settings.whatsapp, `Hola! Soy ${member.firstName} ${member.lastName}, socio N.º ${member.number}.`);

  return (
    <div className="space-y-4">
      {/* Credencial digital: se muestra en recepción para registrar el ingreso */}
      <section className="overflow-hidden rounded-2xl bg-ink text-white shadow-lg">
        <div className="flex items-center gap-3 p-4">
          <Avatar photoId={showPhoto ? member.photoId : null} name={`${member.firstName} ${member.lastName}`} size="lg" className="ring-2 ring-accent" />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold">
              {member.firstName} {member.lastName}
            </p>
            <p className="text-sm text-zinc-400">Socio N.º {member.number}</p>
          </div>
        </div>
        <div className={cn("px-4 py-2 text-center text-sm font-bold", STATUS_STYLE[status.color])}>{status.label}</div>
        {status.debtBlocked && (
          <div className="bg-red-50 px-4 py-3 text-center text-sm text-red-800">
            Tu acceso está bloqueado por deuda. Debés <strong>{money(account.overdueCents)}</strong>. Al pagar se habilita de inmediato.
          </div>
        )}
        {status.frozenUntil && status.access.result === "DENIED" && (
          <div className="bg-sky-50 px-4 py-3 text-center text-sm text-sky-900">
            Tu membresía está congelada hasta el <strong>{formatDate(status.frozenUntil)}</strong>.
          </div>
        )}
        <div className="flex flex-col items-center gap-2 bg-white p-5">
          <DynamicQr biometricRequired={ctx.settings.qrBiometricRequired} hasPasskey={passkey} />
        </div>
      </section>

      {notifications.length > 0 && (
        <Link href="/socio/avisos" className="block rounded-2xl border border-accent bg-accent-soft p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Avisos nuevos</p>
          {notifications.map((n) => (
            <p key={n.id} className="mt-1 text-sm">
              <span className="font-semibold">{n.title}:</span> {n.body}
            </p>
          ))}
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3">
        <Tile label="Membresía" value={status.current?.planName ?? status.latest?.planName ?? "Sin plan"} href="/socio/membresia" />
        <Tile
          label={status.state === "EXPIRED" ? "Venció el" : "Vence el"}
          value={status.latest ? formatDate(status.latest.endDate) : "—"}
          hint={status.daysLeft !== null && status.daysLeft >= 0 ? `Faltan ${status.daysLeft} días` : undefined}
          href="/socio/membresia"
        />
        <Tile
          label="Estado de cuenta"
          value={account.balanceCents > 0 ? money(account.balanceCents) : account.balanceCents < 0 ? `A favor ${money(-account.balanceCents)}` : "Al día"}
          hint={account.overdueCents > 0 ? `Vencido: ${money(account.overdueCents)}` : account.balanceCents > 0 ? "Pendiente" : undefined}
          tone={account.overdueCents > 0 ? "danger" : undefined}
          href="/socio/pagos"
        />
        <Tile
          label="Último ingreso"
          value={lastVisit ? formatDate(calendarDateInTz(lastVisit.checkInAt, ctx.settings.timezone)) : "—"}
          hint={lastVisit ? formatDateTime(lastVisit.checkInAt, ctx.settings.timezone).split(" ").pop() : undefined}
          href="/socio/asistencias"
        />
      </section>

      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 font-semibold text-white shadow-sm">
          <MessageCircle className="size-5" /> Escribirle al gimnasio
        </a>
      )}
    </div>
  );
}

function Tile({ label, value, hint, href, tone }: { label: string; value: string; hint?: string; href: string; tone?: "danger" }) {
  return (
    <Link href={href} className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-3.5 shadow-sm active:scale-[0.99]">
      <span className="flex items-center justify-between text-xs font-medium text-zinc-500">
        {label} <ChevronRight className="size-3.5" />
      </span>
      <span className={cn("mt-1 line-clamp-2 break-words font-display text-lg font-bold leading-tight", tone === "danger" && "text-red-600")}>{value}</span>
      {hint && <span className={cn("text-xs", tone === "danger" ? "text-red-600" : "text-zinc-500")}>{hint}</span>}
    </Link>
  );
}
