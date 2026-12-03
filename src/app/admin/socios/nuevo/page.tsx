import type { Metadata } from "next";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { MemberForm } from "@/components/members/member-form";
import { createMemberAction } from "../actions";

export const metadata: Metadata = { title: "Nuevo socio" };

export default async function NewMemberPage() {
  await requireStaff("members.manage");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nuevo socio" description="Después de guardar vas a poder tomarle la foto y asignarle un plan." back={{ href: "/admin/socios", label: "Socios" }} />
      <Card>
        <CardBody>
          <MemberForm action={createMemberAction} submitLabel="Guardar y continuar" />
        </CardBody>
      </Card>
    </div>
  );
}
