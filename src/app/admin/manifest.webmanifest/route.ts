import { brand } from "@/config/brand";
import { buildManifest, manifestResponse } from "@/server/pwa";

export function GET() {
  return manifestResponse(
    buildManifest({
      name: `${brand.name} · Panel`,
      shortName: `${brand.name} Panel`,
      startUrl: "/admin",
      scope: "/",
      description: "Panel administrativo del gimnasio",
    }),
  );
}
