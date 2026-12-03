import type { Metadata } from "next";
import { requireMember } from "@/server/auth/guards";
import { getPortalMemberships } from "@/server/modules/portal/service";
import { PortalCard, PortalEmpty, PortalTitle } from "@/components/portal/section";
import { Badge } from "@/components/ui/badge";
import { formatDate, todayInTz } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Membresía" };

export default async function MemberMembershipPage() {
  const ctx = await requireMember();
  const memberships = await getPortalMemberships(ctx);
  const today = todayInTz(ctx.settings.timezone);
  const current = memberships.find((m) => m.status === "ACTIVE" && m.startDate <= today && m.endDate >= today);
  const history = memberships.filter((m) => m.id !== current?.id);

  return (
    <>
      <PortalTitle title="Membresía" subtitle="Para cambiar de plan, consultá en recepción." />
      <PortalCard title="Plan actual" className="mb-4">
        {current ? (
          <div className="p-4">
            <p className="font-display text-xl font-bold">{current.plan.name}</p>
            {current.plan.description && <p className="text-sm text-zinc-600">{current.plan.description}</p>}
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-zinc-500">Precio</dt>
                <dd className="tabular font-semibold">{formatMoney(current.price, ctx.settings.currency)}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Inicio</dt>
                <dd className="font-semibold">{formatDate(current.startDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-500">Vencimiento</dt>
                <dd className="font-semibold">{formatDate(current.endDate)}</dd>
              </div>
            </dl>
            {current.plan.conditions && <p className="mt-3 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600">{current.plan.conditions}</p>}
            {current.freezes.length > 0 && (
              <p className="mt-3 text-xs text-zinc-500">
                Congelada {current.freezes.length} {current.freezes.length === 1 ? "vez" : "veces"} ({current.freezes.reduce((s, f) => s + f.days, 0)} días): el vencimiento ya incluye esos días.
              </p>
            )}
          </div>
        ) : (
          <PortalEmpty text="No tenés una membresía vigente." />
        )}
      </PortalCard>
      <PortalCard title="Historial">
        {history.length === 0 ? (
          <PortalEmpty text="Sin membresías anteriores." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {history.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">{m.plan.name}</p>
                  <p className="text-xs text-zinc-500">
                    {formatDate(m.startDate)} al {formatDate(m.endDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular">{formatMoney(m.price, ctx.settings.currency)}</p>
                  {m.status === "CANCELLED" ? <Badge tone="gray">Cancelada</Badge> : m.startDate > today ? <Badge tone="blue">Próxima</Badge> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PortalCard>
    </>
  );
}
