import { NextResponse } from "next/server";
import { getSession } from "@/server/auth/guards";
import { loadMemberContext, loadStaffContext } from "@/server/context";
import { storage } from "@/server/storage";

/**
 * Entrega archivos privados (fotos de socios y logos) validando sesión, gimnasio y permiso.
 * Nunca hay URLs públicas a fotos de personas.
 *  - /api/files/photo/:memberPhotoId
 *  - /api/files/logo/:fileId
 */
export async function GET(_req: Request, { params }: RouteContext<"/api/files/[kind]/[id]">) {
  const { kind, id } = await params;
  const session = await getSession();
  if (!session?.tenantId || (session.context !== "STAFF" && session.context !== "MEMBER")) {
    return new NextResponse("No autorizado", { status: 401 });
  }

  let file: { storageKey: string; mimeType: string } | null = null;

  if (session.context === "STAFF") {
    const ctx = await loadStaffContext(session.userId, session.tenantId);
    if (!ctx) return new NextResponse("No autorizado", { status: 401 });
    if (kind === "photo") {
      const allowed = ["members.view", "members.photo", "access.checkin"].some((p) => ctx.permissions.has(p as never));
      if (!allowed) return new NextResponse("Prohibido", { status: 403 });
      const photo = await ctx.db.memberPhoto.findUnique({ where: { id }, include: { file: true } });
      file = photo?.file ?? null;
    } else if (kind === "logo" && ctx.settings.logoFileId === id) {
      file = await ctx.db.storedFile.findUnique({ where: { id } });
    }
  } else {
    const ctx = await loadMemberContext(session.userId, session.tenantId);
    if (!ctx) return new NextResponse("No autorizado", { status: 401 });
    if (kind === "photo") {
      // El socio solo ve SU foto, y solo si el gimnasio lo permite.
      if (!ctx.settings.memberCanSeePhoto) return new NextResponse("Prohibido", { status: 403 });
      const photo = await ctx.db.memberPhoto.findFirst({ where: { id, memberId: ctx.memberId }, include: { file: true } });
      file = photo?.file ?? null;
    } else if (kind === "logo" && ctx.settings.logoFileId === id) {
      file = await ctx.db.storedFile.findUnique({ where: { id } });
    }
  }

  if (!file) return new NextResponse("No encontrado", { status: 404 });
  const data = await storage.get(file.storageKey).catch(() => null);
  if (!data) return new NextResponse("No encontrado", { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": file.mimeType,
      // Cada foto tiene un id nuevo: se puede cachear en el navegador, pero nunca en proxies compartidos.
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
