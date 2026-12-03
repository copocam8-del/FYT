import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { AVAILABLE_MODULES } from "@/config/modules";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { IdentityForm, LogoForm, ModulesForm, NamedItemForm, RulesForm } from "@/components/settings/forms";
import { cn } from "@/lib/cn";
import { expenseCategoryAction, identityAction, logoAction, modulesAction, paymentMethodAction, rulesAction } from "./actions";

export const metadata: Metadata = { title: "Configuración" };

const TABS = [
  { key: "gimnasio", label: "Gimnasio" },
  { key: "reglas", label: "Reglas y cobranza" },
  { key: "modulos", label: "Módulos" },
  { key: "cobros", label: "Medios de pago y gastos" },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/admin/configuracion">) {
  const ctx = await requireStaff("settings.manage");
  const tabParam = String((await searchParams).tab ?? "");
  const tab = TABS.find((t) => t.key === tabParam)?.key ?? "gimnasio";
  const s = ctx.settings;

  return (
    <>
      <PageHeader title="Configuración" description="Todo lo que cambies acá queda registrado en la auditoría." />
      <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-zinc-200">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/configuracion?tab=${t.key}`}
            className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", tab === t.key ? "border-zinc-900 text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800")}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "gimnasio" && (
        <div className="space-y-4">
          <Card>
            <CardHeader title="Logo" description="Aparece en el panel, el portal del socio y los comprobantes." />
            <CardBody>
              <LogoForm action={logoAction} logoUrl={s.logoFileId ? `/api/files/logo/${s.logoFileId}` : null} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Identidad y contacto" />
            <CardBody>
              <IdentityForm
                action={identityAction}
                values={{
                  displayName: s.displayName ?? "",
                  primaryColor: s.primaryColor,
                  businessName: s.businessName ?? "",
                  taxId: s.taxId ?? "",
                  phone: s.phone ?? "",
                  whatsapp: s.whatsapp ?? "",
                  email: s.email ?? "",
                  address: s.address ?? "",
                  openingHours: s.openingHours ?? "",
                  googleReviewUrl: s.googleReviewUrl ?? "",
                }}
              />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === "reglas" && (
        <Card>
          <CardHeader title="Reglas" description="Definen el semáforo de recepción, la cobranza y el portal del socio." />
          <CardBody>
            <RulesForm
              action={rulesAction}
              freezeEnabled={ctx.modules.has("MEMBERSHIP_FREEZE")}
              capacityEnabled={ctx.modules.has("CAPACITY")}
              values={{
                debtBlockAfterDays: s.debtBlockAfterDays,
                expiredAccessPolicy: s.expiredAccessPolicy,
                frozenAccessPolicy: s.frozenAccessPolicy,
                dueSoonDays: s.dueSoonDays,
                inactivityDays: s.inactivityDays,
                maxCapacity: s.maxCapacity,
                defaultGraceDays: s.defaultGraceDays,
                autoLateFee: s.autoLateFee,
                memberCanSeePhoto: s.memberCanSeePhoto,
                qrBiometricRequired: s.qrBiometricRequired,
                printedCredentialEnabled: s.printedCredentialEnabled,
                freezeMaxDaysPerYear: s.freezeMaxDaysPerYear,
                freezeMinDays: s.freezeMinDays,
                freezeConditions: s.freezeConditions ?? "",
              }}
            />
          </CardBody>
        </Card>
      )}

      {tab === "modulos" && (
        <Card>
          <CardHeader title="Módulos opcionales" description="Activá solo lo que tu gimnasio usa. Desactivar un módulo oculta sus pantallas pero no borra datos." />
          <CardBody>
            <ModulesForm action={modulesAction} modules={AVAILABLE_MODULES.map((m) => ({ key: m.key, name: m.name, description: m.description, enabled: ctx.modules.has(m.key) }))} />
          </CardBody>
        </Card>
      )}

      {tab === "cobros" && <PaymentSettings ctx={ctx} />}
    </>
  );
}

async function PaymentSettings({ ctx }: { ctx: Awaited<ReturnType<typeof requireStaff>> }) {
  const [methods, categories] = await Promise.all([
    ctx.db.paymentMethod.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
    ctx.db.expenseCategory.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] }),
  ]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Medios de pago" description="Los marcados como efectivo impactan en la caja." />
        <CardBody className="divide-y divide-zinc-100">
          {methods.map((m) => (
            <NamedItemForm key={m.id} action={paymentMethodAction.bind(null, m.id)} name={m.name} active={m.active} isCash={m.isCash} showCash />
          ))}
          <NamedItemForm action={paymentMethodAction.bind(null, null)} showCash isNew />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Categorías de gastos" />
        <CardBody className="divide-y divide-zinc-100">
          {categories.map((c) => (
            <NamedItemForm key={c.id} action={expenseCategoryAction.bind(null, c.id)} name={c.name} active={c.active} />
          ))}
          <NamedItemForm action={expenseCategoryAction.bind(null, null)} isNew />
        </CardBody>
      </Card>
    </div>
  );
}
