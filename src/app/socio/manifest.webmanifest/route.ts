import { brand } from "@/config/brand";
import { buildManifest, manifestResponse } from "@/server/pwa";

export function GET() {
  return manifestResponse(
    buildManifest({
      name: `${brand.name} · Mi gimnasio`,
      shortName: brand.name,
      startUrl: "/socio",
      scope: "/",
      description: "Tu membresía, pagos, rutina y QR de ingreso",
    }),
  );
}
