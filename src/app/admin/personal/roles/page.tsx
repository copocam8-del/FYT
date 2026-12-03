import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { PERMISSION_GROUPS, PERMISSIONS } from "@/server/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { RoleEditor } from "@/components/staff/role-editor";
import { saveRoleAction } from "../actions";

export const metadata: Metadata = { title: "Roles y permisos" };

const groups = PERMISSION_GROUPS.map((g) => ({ label: g.label, permissions: g.permissions.map((p) => ({ key: p, label: PERMISSIONS[p] })) }));

export default async function RolesPage() {
  const ctx = await requireStaff("staff.manage");
  const roles = await ctx.db.role.findMany({ orderBy: [{ isOwner: "desc" }, { createdAt: "asc" }], include: { _count: { select: { employees: true } } } });
  return (
    <>
      <PageHeader title="Roles y permisos" description="Los cambios se aplican en el próximo clic de cada empleado." back={{ href: "/admin/personal", label: "Personal" }} />
      <div className="space-y-4">
        {roles.map((r) => (
          <Card key={r.id}>
            <CardHeader title={r.name} description={`${r._count.employees} ${r._count.employees === 1 ? "empleado" : "empleados"}${r.isOwner ? " · tiene todos los permisos y no se edita" : ""}`} />
            <CardBody>
              <RoleEditor action={saveRoleAction.bind(null, r.id)} groups={groups} name={r.name} granted={r.permissions} locked={r.isOwner} />
            </CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader title="Nuevo rol" />
          <CardBody>
            <RoleEditor action={saveRoleAction.bind(null, null)} groups={groups} granted={[]} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
