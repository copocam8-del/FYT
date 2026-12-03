import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requirePlatformAdmin } from "@/server/auth/guards";
import { listTenantsForPlatform } from "@/server/modules/platform/tenants";
import { moduleInfo } from "@/config/modules";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/ui/stat";
import { LinkButton } from "@/components/ui/button";
import { calendarDateInTz, formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Gimnasios" };

export default async function PlatformHome() {
  await requirePlatformAdmin();
  const tenants = await listTenantsForPlatform();
  const active = tenants.filter((t) => t.status === "ACTIVE");
  return (
    <>
      <PageHeader
        title="Gimnasios"
        actions={
          <LinkButton href="/plataforma/nuevo">
            <Plus className="size-4" /> Nuevo gimnasio
          </LinkButton>
        }
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Gimnasios activos" value={active.length} hint={`${tenants.length - active.length} suspendidos`} />
        <Stat label="Socios activos (total)" value={active.reduce((s, t) => s + t._count.members, 0)} />
        <Stat label="Personal activo (total)" value={active.reduce((s, t) => s + t._count.employees, 0)} />
      </div>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Gimnasio</Th>
              <Th>Estado</Th>
              <Th>Socios</Th>
              <Th>Módulos</Th>
              <Th>Último ingreso</Th>
              <Th>Alta</Th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => (
              <Tr key={t.id}>
                <Td main>
                  <Link href={`/plataforma/${t.id}`} className="hover:underline">
                    {t.settings?.displayName ?? t.name}
                  </Link>
                  <span className="block text-xs font-normal text-zinc-500">{t.slug}</span>
                </Td>
                <Td label="Estado">{t.status === "ACTIVE" ? <Badge tone="green">Activo</Badge> : <Badge tone="red">Suspendido</Badge>}</Td>
                <Td label="Socios" className="tabular">{t._count.members}</Td>
                <Td label="Módulos" className="text-xs text-zinc-600">{t.enabledModules.map((m) => moduleInfo(m)?.name ?? m).join(", ") || "—"}</Td>
                <Td label="Último ingreso" className="tabular">{t.lastCheckIn ? formatDate(calendarDateInTz(t.lastCheckIn, "America/Argentina/Buenos_Aires")) : "—"}</Td>
                <Td label="Alta" className="tabular">{formatDate(calendarDateInTz(t.createdAt, "America/Argentina/Buenos_Aires"))}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
