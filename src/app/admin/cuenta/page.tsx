import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { rawDb } from "@/server/db/raw";
import { listAccessOptions } from "@/server/auth/session";
import { changePasswordAction } from "@/app/(auth)/account-actions";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ChangePasswordForm } from "@/components/portal/password-form";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function StaffAccountPage() {
  const ctx = await requireStaff();
  const [user, options] = await Promise.all([rawDb.user.findUniqueOrThrow({ where: { id: ctx.userId! }, select: { email: true, name: true } }), listAccessOptions(ctx.userId!)]);
  return (
    <>
      <PageHeader title="Mi cuenta" description={`${ctx.employeeName} · ${ctx.roleName} en ${ctx.tenantName}`} />
      <div className="grid max-w-3xl gap-4">
        <Card>
          <CardHeader title="Usuario" />
          <CardBody className="text-sm">
            <p>
              Email: <span className="font-medium">{user.email}</span>
            </p>
            {options.length > 1 && (
              <p className="mt-2">
                Tenés {options.length} accesos.{" "}
                <Link href="/ingresar" className="font-medium underline">
                  Cambiar de gimnasio o portal
                </Link>
              </p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Cambiar contraseña" />
          <CardBody className="max-w-sm">
            <ChangePasswordForm action={changePasswordAction} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
