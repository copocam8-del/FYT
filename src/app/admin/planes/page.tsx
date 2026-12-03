import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { durationLabel, listPlans } from "@/server/modules/billing/plans";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PlanDialog } from "@/components/admin/plan-dialog";
import { formatMoney, toCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import { savePlanAction } from "./actions";

export const metadata: Metadata = { title: "Planes" };

const decimal = (cents: number) => (cents / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 });

export default async function PlansPage() {
  const ctx = await requireStaff("plans.manage");
  const trials = ctx.modules.has("TRIALS");
  const plans = await listPlans(ctx, { includeInactive: true });

  return (
    <>
      <PageHeader
        title="Planes"
        description="Cambiar el precio de un plan no modifica las membresías ya asignadas."
        actions={<PlanDialog action={savePlanAction.bind(null, null)} trialsEnabled={trials} triggerLabel="Nuevo plan" defaultGraceDays={ctx.settings.defaultGraceDays} autoLateFee={ctx.settings.autoLateFee} />}
      />
      <Card>
        {plans.length === 0 ? (
          <EmptyState title="Todavía no hay planes" description="Creá el primero para poder asignar membresías." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Plan</Th>
                <Th>Duración</Th>
                <Th className="text-right">Precio</Th>
                <Th>Tolerancia</Th>
                <Th>Recargo</Th>
                <Th>Membresías</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <Tr key={p.id} className={cn(!p.active && "text-zinc-400")}>
                  <Td main>
                    {p.name}
                    {p.isTrial && <Badge tone="blue" className="ml-2">Prueba</Badge>}
                    {!p.active && <Badge className="ml-2">Inactivo</Badge>}
                    {p.description && <p className="text-xs font-normal text-zinc-500">{p.description}</p>}
                  </Td>
                  <Td label="Duración">{durationLabel(p.durationValue, p.durationUnit)}</Td>
                  <Td label="Precio" className="tabular text-right font-semibold">{formatMoney(p.price, ctx.settings.currency)}</Td>
                  <Td label="Tolerancia">{p.graceDays === null ? `${ctx.settings.defaultGraceDays} días (general)` : `${p.graceDays} días`}</Td>
                  <Td label="Recargo" className="tabular">{p.lateFee ? formatMoney(p.lateFee, ctx.settings.currency) : "—"}</Td>
                  <Td label="Membresías" className="tabular">{p._count.memberships}</Td>
                  <Td className="text-right">
                    <PlanDialog
                      action={savePlanAction.bind(null, p.id)}
                      trialsEnabled={trials}
                      triggerLabel="Editar"
                      defaultGraceDays={ctx.settings.defaultGraceDays}
                      autoLateFee={ctx.settings.autoLateFee}
                      initial={{
                        name: p.name,
                        description: p.description ?? "",
                        price: decimal(toCents(p.price)),
                        durationValue: p.durationValue,
                        durationUnit: p.durationUnit,
                        graceDays: p.graceDays,
                        lateFee: p.lateFee ? decimal(toCents(p.lateFee)) : "",
                        conditions: p.conditions ?? "",
                        isTrial: p.isTrial,
                        active: p.active,
                      }}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
