import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { CashSessionView, sessionTitle } from "@/components/admin/cash-session-view";
import { formatMoney, toCents } from "@/lib/money";

export const metadata: Metadata = { title: "Detalle de caja" };

export default async function CashSessionPage({ params }: PageProps<"/admin/caja/[id]">) {
  const ctx = await requireStaff("cash.view");
  const { id } = await params;
  const session = await ctx.db.cashSession.findUnique({ where: { id } });
  if (!session) notFound();
  const diff = toCents(session.difference);
  return (
    <>
      <PageHeader title="Detalle de caja" description={sessionTitle(session, ctx.settings.timezone)} back={{ href: "/admin/caja", label: "Caja" }} />
      {session.status === "CLOSED" && (
        <Alert tone={diff === 0 ? "success" : "warning"} className="mb-4" title={diff === 0 ? "Cerró sin diferencias" : `Diferencia: ${formatMoney(diff / 100, ctx.settings.currency)}`}>
          Esperado {formatMoney(session.expectedAmount, ctx.settings.currency)} · Contado {formatMoney(session.countedAmount, ctx.settings.currency)}
          {session.notes && <p className="mt-1">Notas: {session.notes}</p>}
        </Alert>
      )}
      <CashSessionView ctx={ctx} sessionId={id} />
    </>
  );
}
