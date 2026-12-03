import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePlatformAdmin } from "@/server/auth/guards";
import { rawDb } from "@/server/db/raw";
import { AVAILABLE_MODULES } from "@/config/modules";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ModulesForm } from "@/components/settings/forms";
import { ActionButton } from "@/components/members/member-dialogs";
import { setTenantModulesAction, setTenantStatusAction } from "../actions";

export const metadata: Metadata = { title: "Gimnasio" };

export default async function TenantPage({ params }: PageProps<"/plataforma/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  const t = await rawDb.tenant.findUnique({
    where: { id },
    include: {
      settings: true,
      employees: { where: { role: { isOwner: true } }, select: { firstName: true, lastName: true, email: true, active: true } },
      _count: { select: { members: true, payments: true, accessLogs: true } },
    },
  });
  if (!t) notFound();
  return (
    <>
      <PageHeader
        title={t.settings?.displayName ?? t.name}
        description={`Identificador: ${t.slug}`}
        back={{ href: "/plataforma", label: "Gimnasios" }}
        actions={t.status === "ACTIVE" ? <Badge tone="green">Activo</Badge> : <Badge tone="red">Suspendido</Badge>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Resumen" />
          <CardBody className="space-y-2 text-sm">
            <p>Socios: {t._count.members} · Pagos: {t._count.payments} · Ingresos registrados: {t._count.accessLogs}</p>
            <p>
              Dueños:{" "}
              {t.employees.map((e) => `${e.firstName} ${e.lastName}${e.email ? ` (${e.email})` : ""}${e.active ? "" : " [inactivo]"}`).join(", ") || "—"}
            </p>
            {t.settings?.phone && <p>Teléfono: {t.settings.phone}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Estado del servicio" description="Suspender bloquea el acceso del personal y de los socios. No borra datos." />
          <CardBody>
            {t.status === "ACTIVE" ? (
              <ActionButton action={setTenantStatusAction.bind(null, t.id, "SUSPENDED")} confirm="¿Suspender este gimnasio? Nadie podrá entrar hasta que lo reactives." size="md">
                Suspender gimnasio
              </ActionButton>
            ) : (
              <ActionButton action={setTenantStatusAction.bind(null, t.id, "ACTIVE")} size="md">
                Reactivar gimnasio
              </ActionButton>
            )}
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Módulos opcionales" />
          <CardBody>
            <ModulesForm action={setTenantModulesAction.bind(null, t.id)} modules={AVAILABLE_MODULES.map((m) => ({ key: m.key, name: m.name, description: m.description, enabled: t.enabledModules.includes(m.key) }))} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
