import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { EmployeeForm } from "@/components/staff/employee-form";
import { saveEmployeeAction } from "../actions";

export const metadata: Metadata = { title: "Nuevo empleado" };

export default async function NewEmployeePage() {
  const ctx = await requireStaff("staff.manage");
  const roles = await ctx.db.role.findMany({ where: ctx.isOwner ? {} : { isOwner: false }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader title="Nuevo empleado" back={{ href: "/admin/personal", label: "Personal" }} />
      <Card className="max-w-3xl">
        <CardBody>
          <EmployeeForm action={saveEmployeeAction.bind(null, null)} roles={roles} />
        </CardBody>
      </Card>
    </>
  );
}
