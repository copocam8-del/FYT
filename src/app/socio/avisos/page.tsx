import type { Metadata } from "next";
import { requireMember } from "@/server/auth/guards";
import { markNotificationsRead } from "@/server/modules/portal/service";
import { PortalCard, PortalEmpty, PortalTitle } from "@/components/portal/section";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Avisos" };

export default async function MemberNotificationsPage() {
  const ctx = await requireMember();
  const items = await ctx.db.notification.findMany({ where: { memberId: ctx.memberId }, orderBy: { createdAt: "desc" }, take: 50 });
  // Se muestran destacadas las no leídas y quedan marcadas como leídas para la próxima visita.
  if (items.some((n) => !n.readAt)) await markNotificationsRead(ctx);
  return (
    <>
      <PortalTitle title="Avisos" />
      <PortalCard>
        {items.length === 0 ? (
          <PortalEmpty text="No tenés avisos." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {items.map((n) => (
              <li key={n.id} className={cn("px-4 py-3", !n.readAt && "bg-accent-soft")}>
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="text-sm text-zinc-700">{n.body}</p>
                <p className="mt-0.5 text-xs text-zinc-400">{formatDateTime(n.createdAt, ctx.settings.timezone)}</p>
              </li>
            ))}
          </ul>
        )}
      </PortalCard>
    </>
  );
}
