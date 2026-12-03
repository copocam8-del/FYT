import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // La cámara se usa para fotos de socios y escaneo de QR; solo desde el propio sitio.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Todas las pantallas dependen de la sesión del usuario: se renderizan por request (ver DECISIONES T12).
  cacheComponents: false,
  experimental: {
    // Habilita forbidden() para respuestas 403 con pantalla propia.
    authInterrupts: true,
    serverActions: { bodySizeLimit: "6mb" },
  },
  serverExternalPackages: ["pg", "bcryptjs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
