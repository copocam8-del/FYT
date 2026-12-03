/** Utilidades de color para la personalización de cada gimnasio. */

export function isHexColor(value: string | null | undefined): value is string {
  return !!value && /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Devuelve texto oscuro o claro según el contraste con el color de fondo (WCAG). */
export function readableForeground(hex: string): string {
  if (!isHexColor(hex)) return "#00141a";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? "#0a0a0a" : "#ffffff";
}

/** Variables CSS del tema de un gimnasio. */
export function themeVars(primary: string | null | undefined, fallback = "#00E5FF"): Record<string, string> {
  const accent = isHexColor(primary) ? primary : fallback;
  return { "--accent": accent, "--accent-fg": readableForeground(accent) };
}
