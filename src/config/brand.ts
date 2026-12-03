/**
 * Identidad del PRODUCTO (no del gimnasio).
 *
 * Este es el ÚNICO lugar donde se define el nombre, el logo y los colores de la plataforma.
 * Para cambiar la marca: editá este archivo y reemplazá los archivos de /public/brand.
 * Cada gimnasio puede sobreescribir nombre, logo y colores desde Configuración → Identidad visual.
 */
export const brand = {
  name: "FYT",
  tagline: "Gestión integral para gimnasios",
  logo: "/brand/logo.png",
  logoAlt: "/brand/logo-alternativo.png",
  icon: "/brand/icon-512.png",
  colors: {
    /** Celeste flúor tomado del logo: color de acento (botones, indicadores). */
    accent: "#00E5FF",
    /** Fondo oscuro principal. */
    dark: "#0A0A0A",
    light: "#FFFFFF",
  },
  supportEmail: "soporte@fyt.app",
} as const;

export type Brand = typeof brand;
