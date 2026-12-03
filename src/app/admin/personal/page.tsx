import type { Metadata } from "next";
import Link from "next/link";
import { Plus, ShieldCheck } from "lucide-react";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Personal" };

export default async function StaffPage() {
  const ctx = await requireStaff("staff.manage");
  const employees = await ctx.db.employee.findMany({
    orderBy: [{ active: "desc" }, { lastName: "asc" }],
    include: { role: { select: { name: true, isOwner: true } }, user: { select: { passwordHash: true, lastLoginAt: true } } },
  });
  return (
    <>
      <PageHeader
        title="Personal"
        description="Empleados y su acceso al panel."
        actions={
          <>
            <LinkButton href="/admin/personal/roles" variant="secondary">
              <ShieldCheck className="size-4" /> Roles y permisos
            </LinkButton>
            <LinkButton href="/admin/personal/nuevo">
              <Plus className="size-4" /> Nuevo empleado
            </LinkButton>
          </>
        }
      />
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Nombre</Th>
              <Th>Puesto</Th>
              <Th>Rol</Th>
              <Th>Acceso</Th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => (
              <Tr key={e.id} className={cn(!e.active && "text-zinc-400")}>
                <Td main>
                  <Link href={`/admin/personal/${e.id}`} className="hover:underline">
                    {e.lastName}, {e.firstName}
                  </Link>
                  {e.id === ctx.employeeId && <span className="ml-1 text-xs text-zinc-400">(vos)</span>}
                </Td>
                <Td label="Puesto">{e.position ?? "—"}</Td>
                <Td label="Rol">{e.role ? <Badge tone={e.role.isOwner ? "accent" : "gray"}>{e.role.name}</Badge> : "—"}</Td>
                <Td label="Acceso">
                  {!e.active ? (
                    <Badge>Inactivo</Badge>
                  ) : !e.role ? (
                    <span className="text-xs text-zinc-500">Sin acceso</span>
                  ) : !e.user ? (
                    <span className="text-xs text-zinc-500">No invitado</span>
                  ) : !e.user.passwordHash ? (
                    <Badge tone="yellow">Invitación pendiente</Badge>
                  ) : (
                    <Badge tone="green">Activo</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
