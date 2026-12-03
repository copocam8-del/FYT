import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/server/auth/guards";
import { memberQrSvg } from "@/server/qr";
import { PageHeader } from "@/components/ui/page-header";
import { PrintButton } from "@/components/ui/print-button";
import { Avatar } from "@/components/ui/avatar";

export const metadata: Metadata = { title: "Credencial" };

/** Credencial física con QR para socios sin celular (tamaño tarjeta: 85,6 × 54 mm). */
export default async function CredentialPage({ params }: PageProps<"/admin/socios/[id]/credencial">) {
  const ctx = await requireStaff("members.view");
  // N14: la credencial impresa (QR fijo) solo existe si el gimnasio la habilitó.
  if (!ctx.settings.printedCredentialEnabled) notFound();
  const { id } = await params;
  const member = await ctx.db.member.findUnique({ where: { id } });
  if (!member) notFound();
  const svg = await memberQrSvg(member.qrToken);
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Credencial QR"
          description="Imprimila en tamaño tarjeta. Si el socio la pierde, regenerá el QR desde su ficha."
          back={{ href: `/admin/socios/${id}`, label: "Ficha del socio" }}
          actions={<PrintButton />}
        />
      </div>
      <div className="flex justify-center py-6">
        <div className="flex h-[54mm] w-[85.6mm] overflow-hidden rounded-[3mm] border border-zinc-300 bg-ink text-white shadow-xl print:shadow-none">
          <div className="flex flex-1 flex-col justify-between p-[3.5mm]">
            <div>
              <p className="font-display text-[11pt] font-bold leading-tight text-accent">{ctx.tenantName}</p>
              <p className="text-[6.5pt] uppercase tracking-wider text-zinc-400">Credencial de socio</p>
            </div>
            <div className="flex items-center gap-[2.5mm]">
              <Avatar photoId={member.photoId} name={`${member.firstName} ${member.lastName}`} size="md" />
              <div className="min-w-0">
                <p className="truncate text-[9pt] font-semibold leading-tight">{member.firstName}</p>
                <p className="truncate text-[9pt] font-semibold leading-tight">{member.lastName}</p>
                <p className="text-[7pt] text-zinc-400">Socio N.º {member.number}</p>
              </div>
            </div>
          </div>
          <div className="flex w-[34mm] items-center justify-center bg-white p-[2.5mm]">
            <div className="size-[29mm] [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
        </div>
      </div>
    </>
  );
}
