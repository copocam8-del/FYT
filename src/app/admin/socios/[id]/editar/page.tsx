import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody } from "@/components/ui/card";
import { MemberForm } from "@/components/members/member-form";
import { updateMemberAction } from "../../actions";

export const metadata: Metadata = { title: "Editar socio" };

export default async function EditMemberPage({ params }: PageProps<"/admin/socios/[id]/editar">) {
  const ctx = await requireStaff("members.manage");
  const { id } = await params;
  const member = await ctx.db.member.findUnique({ where: { id } });
  if (!member) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Editar: ${member.firstName} ${member.lastName}`} back={{ href: `/admin/socios/${id}`, label: "Ficha del socio" }} />
      <Card>
        <CardBody>
          <MemberForm action={updateMemberAction.bind(null, id)} member={member} submitLabel="Guardar cambios" />
        </CardBody>
      </Card>
    </div>
  );
}
