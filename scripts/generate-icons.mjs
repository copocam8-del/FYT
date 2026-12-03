// Genera los íconos de la PWA a partir del logo (public/brand/logo.png).
// Uso: node scripts/generate-icons.mjs  — correr de nuevo si se cambia el logo.
import sharp from "sharp";

const SRC = "public/brand/logo.png";
const BG = { r: 10, g: 10, b: 10, alpha: 1 };

async function icon(size, file, padding) {
  const inner = Math.round(size * (1 - padding * 2));
  const logo = await sharp(SRC).resize({ width: inner, height: inner, fit: "inside" }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(file);
  console.log("ok", file);
}

await icon(192, "public/brand/icon-192.png", 0.08);
await icon(512, "public/brand/icon-512.png", 0.08);
// "maskable": más margen para que Android pueda recortarlo en círculo
await icon(512, "public/brand/icon-maskable-512.png", 0.18);
