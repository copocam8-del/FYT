import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmployeeForm } from "@/components/staff/employee-form";
import { ActionButton, InviteButton } from "@/components/members/member-dialogs";
import { formatDateTime, toInputDate } from "@/lib/dates";
import { toCents } from "@/lib/money";
import { inviteEmployeeAction, saveEmployeeAction, setEmployeeActiveAction } from "../actions";

export const metadata: Metadata = { title: "Empleado" };

export default async function EmployeePage({ params }: PageProps<"/admin/personal/[id]">) {
  const ctx = await requireStaff("staff.manage");
  const { id } = await params;
  const e = await ctx.db.employee.findUnique({ where: { id }, include: { role: true, user: { select: { email: true, passwordHash: true, lastLoginAt: true } } } });
  if (!e) notFound();
  const roles = await ctx.db.role.findMany({ where: ctx.isOwner ? {} : { isOwner: false }, orderBy: { name: "asc" } });
  const roleLocked = !!e.role?.isOwner && !ctx.isOwner;
  const isMe = e.id === ctx.employeeId;
  return (
    <>
      <PageHeader
        title={`${e.firstName} ${e.lastName}`}
        description={e.role ? `Rol: ${e.role.name}` : "Sin acceso al sistema"}
        back={{ href: "/admin/personal", label: "Personal" }}
        actions={!e.active && <Badge>Inactivo</Badge>}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardBody>
            <EmployeeForm
              action={saveEmployeeAction.bind(null, id)}
              roles={roleLocked ? [{ id: e.role!.id, name: e.role!.name }] : roles}
              roleLocked={roleLocked}
              initial={{
                firstName: e.firstName,
                lastName: e.lastName,
                dni: e.dni ?? "",
                email: e.email ?? "",
                phone: e.phone ?? "",
                position: e.position ?? "",
                hireDate: toInputDate(e.hireDate),
                salary: e.salary ? (toCents(e.salary) / 100).toLocaleString("es-AR") : "",
                schedule: e.schedule ?? "",
                notes: e.notes ?? "",
                roleId: e.roleId ?? "",
              }}
            />
          </CardBody>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Acceso al panel" />
            <CardBody className="space-y-3 text-sm">
              {e.user ? (
                <>
                  <p>
                    Usuario: <span className="font-medium">{e.user.email}</span>
                  </p>
                  <p className="text-zinc-500">
                    {e.user.passwordHash ? (e.user.lastLoginAt ? `Último ingreso: ${formatDateTime(e.user.lastLoginAt, ctx.settings.timezone)}` : "Todavía no ingresó.") : "Todavía no activó su cuenta."}
                  </p>
                  {!e.user.passwordHash && e.active && <InviteButton action={inviteEmployeeAction.bind(null, id)} label="Reenviar invitación" />}
                </>
              ) : e.active ? (
                <>
                  <p className="text-zinc-600">Para que entre al panel necesita email y rol. Se le envía un enlace para crear su contraseña.</p>
                  <InviteButton action={inviteEmployeeAction.bind(null, id)} label="Dar acceso al panel" />
                </>
              ) : (
                <p className="text-zinc-500">Empleado inactivo.</p>
              )}
            </CardBody>
          </Card>
          {!isMe && (
            <Card>
              <CardBody>
                {e.active ? (
                  <ActionButton action={setEmployeeActiveAction.bind(null, id, false)} confirm="¿Desactivar al empleado? Pierde el acceso al panel de inmediato. Su historial se conserva.">
                    Desactivar empleado
                  </ActionButton>
                ) : (
                  <ActionButton action={setEmployeeActiveAction.bind(null, id, true)}>Reactivar empleado</ActionButton>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
