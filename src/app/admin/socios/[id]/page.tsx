import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreditCard, Mail, MapPin, Pencil, Phone, Cake, IdCard, Dumbbell } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { loadMemberStatus } from "@/server/modules/members/load-status";
import { getAccountStatement, getAccountSummary } from "@/server/modules/billing/ledger";
import { suggestedStartDate } from "@/server/modules/billing/memberships";
import { durationLabel } from "@/server/modules/billing/plans";
import { listPlans } from "@/server/modules/billing/plans";
import { getOpenSession } from "@/server/modules/cash/service";
import { portalUserEmail } from "@/server/modules/members/service";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { PhotoCapture } from "@/components/members/photo-capture";
import {
  ActionButton,
  AssignPlanDialog,
  FreezeDialog,
  InviteButton,
  ManualChargeDialog,
  PaymentDialog,
  ReasonDialog,
} from "@/components/members/member-dialogs";
import { ageOn, calendarDateInTz, instantDaysAgo, formatDate, formatDateTime, formatTime, todayInTz, toInputDate } from "@/lib/dates";
import { centsToDecimalString, formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import {
  assignMembershipAction,
  cancelMembershipAction,
  deactivateMemberAction,
  freezeMembershipAction,
  inviteMemberAction,
  lateFeeAction,
  manualChargeAction,
  reactivateMemberAction,
  regenerateQrAction,
  registerPaymentAction,
  uploadPhotoAction,
  voidChargeAction,
  voidPaymentAction,
} from "../actions";

export const metadata: Metadata = { title: "Ficha del socio" };

const TABS = [
  { key: "resumen", label: "Resumen" },
  { key: "cuenta", label: "Cuenta corriente" },
  { key: "membresias", label: "Membresías" },
  { key: "asistencias", label: "Asistencias" },
  { key: "rutinas", label: "Rutinas" },
  { key: "historial", label: "Historial" },
] as const;

const CHARGE_STATUS: Record<string, { label: string; tone: "green" | "yellow" | "red" | "gray" }> = {
  PENDING: { label: "Pendiente", tone: "red" },
  PARTIAL: { label: "Pago parcial", tone: "yellow" },
  PAID: { label: "Pagado", tone: "green" },
  VOIDED: { label: "Anulado", tone: "gray" },
};

const AUDIT_LABELS: Record<string, string> = {
  "member.create": "Alta del socio",
  "member.update": "Datos modificados",
  "member.photo": "Foto actualizada",
  "member.deactivate": "Baja",
  "member.reactivate": "Reactivación",
  "member.invite": "Invitación al portal",
  "member.qr_regenerate": "QR regenerado",
};

export default async function MemberPage({ params, searchParams }: PageProps<"/admin/socios/[id]">) {
  const ctx = await requireStaff("members.view");
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "resumen";
  const tz = ctx.settings.timezone;
  const currency = ctx.settings.currency;
  const today = todayInTz(tz);
  const money = (cents: number) => formatMoney(cents / 100, currency);

  const member = await ctx.db.member.findUnique({ where: { id } });
  if (!member) notFound();

  const can = (p: Parameters<typeof ctx.permissions.has>[0]) => ctx.permissions.has(p);
  const [status, account, cashSession, methods, lastVisit, portal] = await Promise.all([
    loadMemberStatus(ctx.db, ctx.settings, id),
    getAccountSummary(ctx.db, id, today),
    getOpenSession(ctx.db),
    ctx.db.paymentMethod.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    ctx.db.accessLog.findFirst({ where: { memberId: id, result: { not: "DENIED" } }, orderBy: { checkInAt: "desc" } }),
    portalUserEmail(member.userId),
  ]);
  if (!status) notFound();

  const name = `${member.firstName} ${member.lastName}`;
  const tabHref = (key: string) => (key === "resumen" ? `/admin/socios/${id}` : `/admin/socios/${id}?tab=${key}`);
  const isActive = member.status === "ACTIVE";

  const plans = can("memberships.manage")
    ? (await listPlans(ctx)).map((p) => ({
        id: p.id,
        name: p.name,
        price: centsToDecimalString(toCents(p.price)).replace(/\.00$/, ""),
        priceLabel: formatMoney(p.price, currency),
        durationLabel: durationLabel(p.durationValue, p.durationUnit),
        isTrial: p.isTrial,
      }))
    : [];
  const suggestedStart = can("memberships.manage") ? toInputDate(await suggestedStartDate(ctx, id)) : "";
  const methodOptions = methods.map((m) => ({ id: m.id, name: m.name, isCash: m.isCash }));
  const suggestedPayment = account.balanceCents > 0 ? centsToDecimalString(account.balanceCents).replace(/\.00$/, "") : "";

  return (
    <>
      <PageHeader title={name} back={{ href: "/admin/socios", label: "Socios" }} />

      {sp.nuevo && (
        <Alert tone="success" title="Socio registrado" className="mb-4">
          Ahora tomale la foto (se usa en recepción para identificarlo) y asignale un plan.
        </Alert>
      )}

      {/* Encabezado de la ficha */}
      <Card className="mb-4">
        <CardBody className="flex flex-col gap-5 md:flex-row md:items-start">
          <div className="flex flex-col items-center gap-3 md:w-44">
            <Avatar photoId={member.photoId} name={name} size="xl" className={cn(!member.photoId && "ring-4 ring-amber-300")} />
            {can("members.photo") && (
              <PhotoCapture upload={uploadPhotoAction.bind(null, id)} autoOpen={!!sp.nuevo && !member.photoId} label={member.photoId ? "Cambiar foto" : "Tomar foto"} />
            )}
            {!member.photoId && <p className="text-center text-xs text-amber-700">Falta la foto (obligatoria)</p>}
          </div>

          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge color={status.color} label={isActive ? status.label : "Dado de baja"} />
              <Badge>N.º {member.number}</Badge>
              {portal?.activated ? <Badge tone="accent">Portal activo</Badge> : member.portalStatus === "INVITED" ? <Badge tone="blue">Invitado al portal</Badge> : null}
            </div>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <Info icon={<IdCard className="size-4" />} label="DNI" value={member.dni} />
              <Info icon={<Cake className="size-4" />} label="Nacimiento" value={member.birthDate ? `${formatDate(member.birthDate)} (${ageOn(member.birthDate, today)} años)` : "—"} />
              <Info icon={<Phone className="size-4" />} label="Teléfono" value={member.phone ?? "—"} />
              <Info icon={<Mail className="size-4" />} label="Email" value={member.email ?? "—"} />
              <Info icon={<MapPin className="size-4" />} label="Dirección" value={member.address ?? "—"} />
              <Info icon={<CreditCard className="size-4" />} label="Inscripción" value={formatDate(member.joinedAt)} />
            </dl>
            {member.notes && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">📝 {member.notes}</p>}
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 md:w-64 md:grid-cols-1">
            <div className="rounded-xl bg-zinc-50 p-3">
              <p className="text-xs uppercase tracking-wide text-zinc-500">Membresía</p>
              <p className="font-semibold">{status.current?.planName ?? status.latest?.planName ?? "Sin plan"}</p>
              <p className="text-sm text-zinc-500">Vence {formatDate(status.latest?.endDate)}</p>
            </div>
            <div className={cn("rounded-xl p-3", account.balanceCents > 0 ? "bg-red-50" : account.balanceCents < 0 ? "bg-emerald-50" : "bg-zinc-50")}>
              <p className="text-xs uppercase tracking-wide text-zinc-500">{account.balanceCents < 0 ? "Saldo a favor" : "Saldo"}</p>
              <p className={cn("tabular font-display text-xl font-bold", account.balanceCents > 0 ? "text-red-600" : account.balanceCents < 0 ? "text-emerald-700" : "")}>
                {money(Math.abs(account.balanceCents))}
              </p>
              {account.overdueCents > 0 && <p className="text-xs text-red-600">Vencido: {money(account.overdueCents)}</p>}
            </div>
          </div>
        </CardBody>
        <div className="flex flex-wrap gap-2 border-t border-zinc-100 px-4 py-3 sm:px-5">
          {isActive && can("payments.collect") && (
            <PaymentDialog action={registerPaymentAction.bind(null, id)} methods={methodOptions} suggestedAmount={suggestedPayment} cashOpen={!!cashSession} />
          )}
          {isActive && can("memberships.manage") && (
            <AssignPlanDialog
              action={assignMembershipAction.bind(null, id)}
              plans={plans}
              methods={methodOptions}
              suggestedStart={suggestedStart}
              cashOpen={!!cashSession}
              canEditPrice={can("charges.manage") || can("plans.manage")}
              canCollect={can("payments.collect")}
              label={status.latest ? "Renovar / asignar plan" : "Asignar plan"}
            />
          )}
          {can("members.manage") && (
            <LinkButton href={`/admin/socios/${id}/editar`} variant="secondary">
              <Pencil className="size-4" /> Editar
            </LinkButton>
          )}
          {ctx.settings.printedCredentialEnabled && (
            <LinkButton href={`/admin/socios/${id}/credencial`} variant="secondary">
              <IdCard className="size-4" /> Credencial QR
            </LinkButton>
          )}
          {isActive && can("members.manage") && (
            <ReasonDialog
              title="Dar de baja"
              description="El socio no podrá ingresar ni usar el portal. Todo su historial se conserva y se puede reactivar."
              triggerLabel="Dar de baja"
              action={deactivateMemberAction.bind(null, id)}
              confirmLabel="Dar de baja"
              danger
            />
          )}
          {!isActive && can("members.manage") && (
            <ReasonDialog title="Reactivar socio" triggerLabel="Reactivar" triggerVariant="primary" triggerSize="md" action={reactivateMemberAction.bind(null, id)} confirmLabel="Reactivar" reasonRequired={false} />
          )}
        </div>
      </Card>

      {/* Pestañas */}
      <nav className="-mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200 px-4 sm:mx-0 sm:px-0" aria-label="Secciones de la ficha">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={tabHref(t.key)}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium",
              t.key === tab ? "border-accent text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800",
            )}
            aria-current={t.key === tab ? "page" : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Membresía actual" />
            <CardBody>
              {status.current ? (
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <Info label="Plan" value={status.current.planName ?? "—"} />
                  <Info label="Estado" value={status.label} />
                  <Info label="Inicio" value={formatDate(status.current.startDate)} />
                  <Info label="Vencimiento" value={formatDate(status.current.endDate)} />
                  <Info label="Días restantes" value={String(status.daysLeft ?? "—")} />
                  <Info label="Último ingreso" value={lastVisit ? formatDateTime(lastVisit.checkInAt, tz) : "—"} />
                </dl>
              ) : (
                <EmptyState title={status.label} description={status.latest ? `Venció el ${formatDate(status.latest.endDate)}.` : "Asignale un plan para habilitar el ingreso."} />
              )}
            </CardBody>
          </Card>
          <AccessPortalCard memberId={id} portal={portal} portalStatus={member.portalStatus} canInvite={isActive && can("members.portal")} canRegenerate={can("members.manage")} hasEmail={!!member.email} printedCredential={ctx.settings.printedCredentialEnabled} />
          <RecentActivity ctxDb={ctx.db} memberId={id} tz={tz} currency={currency} />
        </div>
      )}

      {tab === "cuenta" && <AccountTab ctx={ctx} memberId={id} today={today} money={money} canVoid={can("payments.void")} canCharge={can("charges.manage")} />}

      {tab === "membresias" && <MembershipsTab ctx={ctx} memberId={id} today={today} money={money} />}

      {tab === "asistencias" && <AttendanceTab ctx={ctx} memberId={id} />}

      {tab === "rutinas" && <RoutinesTab ctx={ctx} memberId={id} canManage={can("routines.manage")} />}

      {tab === "historial" && <HistoryTab ctx={ctx} memberId={id} />}
    </>
  );
}

function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
        {icon}
        {label}
      </dt>
      <dd className="truncate font-medium text-zinc-900">{value}</dd>
    </div>
  );
}

type Ctx = Awaited<ReturnType<typeof requireStaff>>;

function AccessPortalCard({
  memberId,
  portal,
  portalStatus,
  canInvite,
  canRegenerate,
  printedCredential,
  hasEmail,
}: {
  memberId: string;
  portal: { email: string; activated: boolean } | null;
  portalStatus: string;
  canInvite: boolean;
  canRegenerate: boolean;
  printedCredential: boolean;
  hasEmail: boolean;
}) {
  return (
    <Card>
      <CardHeader title="Portal y QR" />
      <CardBody className="space-y-3 text-sm">
        <p className="text-zinc-600">
          {portal?.activated
            ? `El socio usa el portal con ${portal.email}.`
            : portalStatus === "INVITED"
              ? "Invitación enviada; todavía no activó su cuenta."
              : "El socio todavía no tiene acceso al portal."}
        </p>
        {canInvite && !portal?.activated && (hasEmail ? <InviteButton action={inviteMemberAction.bind(null, memberId)} label={portalStatus === "INVITED" ? "Reenviar invitación" : "Invitar al portal"} /> : <p className="text-xs text-amber-700">Cargá un email para poder invitarlo.</p>)}
        <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
          {printedCredential && (
            <LinkButton href={`/admin/socios/${memberId}/credencial`} variant="secondary" size="sm">
              Ver / imprimir credencial
            </LinkButton>
          )}
          {canRegenerate && (
            <ActionButton action={regenerateQrAction.bind(null, memberId)} confirm="¿Generar un QR nuevo? Los códigos anteriores (y la credencial impresa, si la tiene) dejarán de funcionar.">
              Regenerar QR
            </ActionButton>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

async function RecentActivity({ ctxDb, memberId, tz, currency }: { ctxDb: Ctx["db"]; memberId: string; tz: string; currency: string }) {
  const [payments, visits] = await Promise.all([
    ctxDb.payment.findMany({ where: { memberId }, orderBy: { paidAt: "desc" }, take: 5, include: { method: true } }),
    ctxDb.accessLog.findMany({ where: { memberId }, orderBy: { checkInAt: "desc" }, take: 6 }),
  ]);
  return (
    <>
      <Card>
        <CardHeader title="Últimos pagos" />
        <CardBody className="p-0 sm:p-0">
          {payments.length === 0 ? (
            <p className="px-5 py-4 text-sm text-zinc-500">Sin pagos registrados.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                  <span>
                    <span className={cn("font-medium", p.status === "VOIDED" && "line-through text-zinc-400")}>Recibo #{p.receiptNumber}</span>
                    <span className="block text-xs text-zinc-500">
                      {formatDateTime(p.paidAt, tz)} · {p.method.name}
                    </span>
                  </span>
                  <span className={cn("tabular font-semibold", p.status === "VOIDED" ? "text-zinc-400 line-through" : "text-emerald-700")}>{formatMoney(p.amount, currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Últimos ingresos" />
        <CardBody className="p-0 sm:p-0">
          {visits.length === 0 ? (
            <p className="px-5 py-4 text-sm text-zinc-500">Todavía no registró ingresos.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {visits.map((v) => (
                <li key={v.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                  <span>{formatDateTime(v.checkInAt, tz)}</span>
                  <AccessResultBadge result={v.result} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </>
  );
}

function AccessResultBadge({ result }: { result: string }) {
  return result === "DENIED" ? <Badge tone="red">Denegado</Badge> : result === "WARNED" ? <Badge tone="yellow">Con advertencia</Badge> : <Badge tone="green">Ingresó</Badge>;
}

async function AccountTab({ ctx, memberId, today, money, canVoid, canCharge }: { ctx: Ctx; memberId: string; today: Date; money: (c: number) => string; canVoid: boolean; canCharge: boolean }) {
  const [lines, pending] = await Promise.all([
    getAccountStatement(ctx.db, memberId),
    ctx.db.charge.findMany({
      where: { memberId, status: { in: ["PENDING", "PARTIAL"] } },
      orderBy: { dueDate: "asc" },
      include: { membership: { include: { plan: true } } },
    }),
  ]);
  const tz = ctx.settings.timezone;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Deudas pendientes" actions={canCharge && <ManualChargeDialog action={manualChargeAction.bind(null, memberId)} today={toInputDate(today)} />} />
        {pending.length === 0 ? (
          <p className="px-5 py-4 text-sm text-zinc-500">No tiene deudas pendientes. 🎉</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Concepto</Th>
                <Th>Vence</Th>
                <Th className="text-right">Importe</Th>
                <Th className="text-right">Pagado</Th>
                <Th className="text-right">Pendiente</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {pending.map((c) => {
                const overdue = c.dueDate < today;
                // N3: con el recargo automático activo, no hay botón manual (lo aplica el sistema).
                const canLateFee = canCharge && !ctx.settings.autoLateFee && overdue && c.type === "MEMBERSHIP" && !!c.membership?.plan.lateFee;
                return (
                  <Tr key={c.id}>
                    <Td main>{c.description}</Td>
                    <Td label="Vence" className={cn("tabular", overdue && "font-semibold text-red-600")}>
                      {formatDate(c.dueDate)} {overdue && "· vencido"}
                    </Td>
                    <Td label="Importe" className="tabular text-right">{money(toCents(c.amount))}</Td>
                    <Td label="Pagado" className="tabular text-right">{money(toCents(c.paidAmount))}</Td>
                    <Td label="Pendiente" className="tabular text-right font-semibold">{money(toCents(c.amount) - toCents(c.paidAmount))}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        {canLateFee && (
                          <ActionButton action={lateFeeAction.bind(null, memberId, c.id)} confirm={`¿Aplicar recargo de ${formatMoney(c.membership!.plan.lateFee!, ctx.settings.currency)}?`} variant="ghost">
                            Recargo
                          </ActionButton>
                        )}
                        {canVoid && (
                          <ReasonDialog title="Anular cargo" description="El cargo queda visible como anulado. Si tenía pagos imputados, ese dinero vuelve a quedar disponible." triggerLabel="Anular" action={voidChargeAction.bind(null, memberId, c.id)} confirmLabel="Anular cargo" danger />
                        )}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader title="Movimientos" description="Cargos y pagos con saldo acumulado." />
        {lines.length === 0 ? (
          <p className="px-5 py-4 text-sm text-zinc-500">Sin movimientos.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Fecha</Th>
                <Th>Detalle</Th>
                <Th className="text-right">Debe</Th>
                <Th className="text-right">Haber</Th>
                <Th className="text-right">Saldo</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <Tr key={`${l.kind}-${l.id}`} className={cn(l.voided && "text-zinc-400")}>
                  <Td label="Fecha" className="tabular whitespace-nowrap">{formatDateTime(l.date, tz)}</Td>
                  <Td main className={cn(l.voided && "line-through")}>
                    {l.description}
                    {l.voided && <Badge className="ml-2">Anulado</Badge>}
                    {l.kind === "charge" && !l.voided && "status" in l.ref && (
                      <Badge tone={CHARGE_STATUS[l.ref.status].tone} className="ml-2">
                        {CHARGE_STATUS[l.ref.status].label}
                      </Badge>
                    )}
                  </Td>
                  <Td label="Debe" className="tabular text-right">{l.debitCents ? money(l.debitCents) : ""}</Td>
                  <Td label="Haber" className="tabular text-right text-emerald-700">{l.creditCents ? money(l.creditCents) : ""}</Td>
                  <Td label="Saldo" className="tabular text-right font-medium">{money(l.balanceCents)}</Td>
                  <Td className="text-right">
                    {l.kind === "payment" && !l.voided && (
                      <div className="flex justify-end gap-1">
                        <LinkButton href={`/admin/pagos/${l.id}/recibo`} variant="ghost" size="sm">
                          Recibo
                        </LinkButton>
                        {canVoid && (
                          <ReasonDialog title="Anular pago" description="El pago queda registrado como anulado y la deuda vuelve a quedar pendiente." triggerLabel="Anular" action={voidPaymentAction.bind(null, memberId, l.id)} confirmLabel="Anular pago" danger />
                        )}
                      </div>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

async function MembershipsTab({ ctx, memberId, today, money }: { ctx: Ctx; memberId: string; today: Date; money: (c: number) => string }) {
  const memberships = await ctx.db.membership.findMany({
    where: { memberId },
    orderBy: { startDate: "desc" },
    include: { plan: true, freezes: { orderBy: { startDate: "asc" } } },
  });
  const canManage = ctx.permissions.has("memberships.manage");
  const freezeEnabled = ctx.modules.has("MEMBERSHIP_FREEZE");
  if (!memberships.length) return <Card><EmptyState title="Sin membresías" description="Todavía no se le asignó ningún plan." /></Card>;
  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>Plan</Th>
            <Th>Período</Th>
            <Th className="text-right">Precio</Th>
            <Th>Estado</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {memberships.map((m) => {
            const current = m.status === "ACTIVE" && m.startDate <= today && m.endDate >= today;
            const state =
              m.status === "CANCELLED" ? { label: "Cancelada", tone: "gray" as const } : current ? { label: "Vigente", tone: "green" as const } : m.startDate > today ? { label: "Próxima", tone: "blue" as const } : { label: "Finalizada", tone: "gray" as const };
            return (
              <Tr key={m.id}>
                <Td main>
                  {m.plan.name}
                  {m.notes && <span className="block text-xs font-normal text-zinc-500">{m.notes}</span>}
                </Td>
                <Td label="Período" className="tabular">
                  {formatDate(m.startDate)} → {formatDate(m.endDate)}
                  {m.frozenDays > 0 && <span className="block text-xs text-sky-700">Congelada {m.frozenDays} días ({m.freezes.map((f) => f.reason).join(", ")})</span>}
                  {m.cancelReason && <span className="block text-xs text-zinc-500">Motivo: {m.cancelReason}</span>}
                </Td>
                <Td label="Precio" className="tabular text-right">{money(toCents(m.price))}</Td>
                <Td label="Estado">
                  <Badge tone={state.tone}>{state.label}</Badge>
                </Td>
                <Td className="text-right">
                  {canManage && m.status === "ACTIVE" && m.endDate >= today && (
                    <div className="flex justify-end gap-1">
                      {freezeEnabled && current && (
                        <FreezeDialog action={freezeMembershipAction.bind(null, memberId, m.id)} today={toInputDate(today)} maxDays={ctx.settings.freezeMaxDaysPerYear} minDays={ctx.settings.freezeMinDays} />
                      )}
                      <ReasonDialog
                        title="Cancelar membresía"
                        triggerLabel="Cancelar"
                        action={cancelMembershipAction.bind(null, memberId, m.id)}
                        confirmLabel="Cancelar membresía"
                        danger
                        extra={
                          ctx.permissions.has("payments.void") ? (
                            <label className="flex items-center gap-2 text-sm">
                              <input type="checkbox" name="voidCharges" defaultChecked className="accent-[var(--accent)]" /> Anular también la cuota pendiente
                            </label>
                          ) : undefined
                        }
                      />
                    </div>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}

async function AttendanceTab({ ctx, memberId }: { ctx: Ctx; memberId: string }) {
  const logs = await ctx.db.accessLog.findMany({ where: { memberId }, orderBy: { checkInAt: "desc" }, take: 100 });
  const tz = ctx.settings.timezone;
  const visits = logs.filter((l) => l.result !== "DENIED");
  const since = instantDaysAgo(30);
  const last30 = visits.filter((l) => l.checkInAt >= since).length;
  return (
    <Card>
      <CardHeader title="Asistencias" description={`${last30} visitas en los últimos 30 días`} />
      {logs.length === 0 ? (
        <EmptyState title="Sin ingresos registrados" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Fecha</Th>
              <Th>Ingreso</Th>
              <Th>Salida</Th>
              <Th>Método</Th>
              <Th>Resultado</Th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <Tr key={l.id}>
                <Td main className="tabular">{formatDate(calendarDateInTz(l.checkInAt, tz))}</Td>
                <Td label="Ingreso" className="tabular">{formatTime(l.checkInAt, tz)}</Td>
                <Td label="Salida" className="tabular">{l.checkOutAt ? formatTime(l.checkOutAt, tz) : "—"}</Td>
                <Td label="Método">{l.method === "QR" ? "QR" : l.method === "SEARCH" ? "Búsqueda" : "Manual"}</Td>
                <Td label="Resultado">
                  <AccessResultBadge result={l.result} />
                  {l.reason && <span className="block text-xs text-zinc-500">{l.reason}</span>}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function RoutinesTab({ ctx, memberId, canManage }: { ctx: Ctx; memberId: string; canManage: boolean }) {
  const routines = await ctx.db.routine.findMany({
    where: { memberId },
    orderBy: { createdAt: "desc" },
    include: { trainer: { select: { firstName: true, lastName: true } }, _count: { select: { days: true } } },
  });
  return (
    <Card>
      <CardHeader
        title="Rutinas"
        actions={
          canManage && (
            <LinkButton href={`/admin/rutinas/nueva?socio=${memberId}`} size="sm">
              <Dumbbell className="size-4" /> Nueva rutina
            </LinkButton>
          )
        }
      />
      {routines.length === 0 ? (
        <EmptyState title="Sin rutinas" description="Todavía no tiene rutinas asignadas." />
      ) : (
        <ul className="divide-y divide-zinc-100">
          {routines.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/rutinas/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-zinc-50">
                <span>
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-xs text-zinc-500">
                    {r._count.days} días · {r.trainer ? `${r.trainer.firstName} ${r.trainer.lastName}` : "Sin entrenador"} · desde {formatDate(r.startDate)}
                  </span>
                </span>
                {r.status === "ACTIVE" ? <Badge tone="green">Actual</Badge> : <Badge>Archivada</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function HistoryTab({ ctx, memberId }: { ctx: Ctx; memberId: string }) {
  const tz = ctx.settings.timezone;
  const [logs, payments, memberships, statusChanges] = await Promise.all([
    ctx.db.auditLog.findMany({ where: { entity: "Member", entityId: memberId }, orderBy: { createdAt: "desc" }, take: 50 }),
    ctx.db.payment.findMany({ where: { memberId }, orderBy: { paidAt: "desc" }, take: 50 }),
    ctx.db.membership.findMany({ where: { memberId }, include: { plan: true }, orderBy: { createdAt: "desc" } }),
    ctx.db.memberStatusChange.findMany({ where: { memberId }, orderBy: { createdAt: "desc" } }),
  ]);
  type Event = { at: Date; title: string; detail?: string };
  const events: Event[] = [
    ...logs.map((l) => ({ at: l.createdAt, title: AUDIT_LABELS[l.action] ?? l.action, detail: l.action === "member.update" && l.after ? `Campos: ${Object.keys(l.after as object).join(", ")}` : undefined })),
    ...payments.map((p) => ({ at: p.paidAt, title: `Pago recibo #${p.receiptNumber}${p.status === "VOIDED" ? " (anulado)" : ""}`, detail: formatMoney(p.amount, ctx.settings.currency) })),
    ...memberships.map((m) => ({ at: m.createdAt, title: `Plan ${m.plan.name}`, detail: `${formatDate(m.startDate)} → ${formatDate(m.endDate)}${m.status === "CANCELLED" ? " · cancelada" : ""}` })),
    ...statusChanges.map((s) => ({ at: s.createdAt, title: s.type === "DEACTIVATED" ? "Baja" : "Reactivación", detail: s.reason ?? undefined })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return (
    <Card>
      <CardHeader title="Historial de actividad" />
      <ol className="relative mx-5 my-4 border-l border-zinc-200">
        {events.map((e, i) => (
          <li key={i} className="mb-4 ml-4">
            <span className="absolute -left-1.5 mt-1.5 size-3 rounded-full border-2 border-white bg-accent" />
            <p className="text-xs text-zinc-500">{formatDateTime(e.at, tz)}</p>
            <p className="text-sm font-medium">{e.title}</p>
            {e.detail && <p className="text-xs text-zinc-500">{e.detail}</p>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
