import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/server/auth/guards";
import { AVAILABLE_MODULES } from "@/config/modules";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { NewTenantForm } from "@/components/platform/new-tenant-form";
import { createTenantAction } from "../actions";

export const metadata: Metadata = { title: "Nuevo gimnasio" };

export default async function NewTenantPage() {
  await requirePlatformAdmin();
  return (
    <>
      <PageHeader
        title="Nuevo gimnasio"
        description="Se crea con roles, medios de pago, categorías de gastos y ejercicios por defecto."
        back={{ href: "/plataforma", label: "Gimnasios" }}
      />
      <Card className="max-w-2xl">
        <CardBody>
          <NewTenantForm action={createTenantAction} modules={AVAILABLE_MODULES.map((m) => ({ key: m.key, name: m.name, description: m.description }))} />
        </CardBody>
      </Card>
    </>
  );
}
