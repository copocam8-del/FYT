import { brand } from "@/config/brand";

/** Manifest de una de las dos PWA (panel o portal). */
export function buildManifest(opts: { name: string; shortName: string; startUrl: string; scope: string; description: string }) {
  return {
    name: opts.name,
    short_name: opts.shortName,
    description: opts.description,
    start_url: opts.startUrl,
    scope: opts.scope,
    display: "standalone",
    orientation: "portrait",
    background_color: brand.colors.dark,
    theme_color: brand.colors.dark,
    lang: "es-AR",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

export function manifestResponse(body: object) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
