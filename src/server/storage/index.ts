import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "@/server/auth/crypto";
import { ValidationError } from "@/server/errors";

/**
 * Almacenamiento de archivos privados (fotos, documentos).
 *
 * Hoy: disco local en UPLOAD_DIR (por defecto ./uploads, fuera de /public).
 * Producción: reemplazar por un servicio tipo S3/R2 implementando la misma interfaz (ver ARQUITECTURA §10).
 * Los archivos NUNCA se sirven directo: pasan por /api/files/[id], que valida sesión, gimnasio y permiso.
 */
export interface FileStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
}

class LocalDiskStorage implements FileStorage {
  constructor(private readonly root: string) {}

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root))) throw new Error("Ruta de archivo inválida");
    return full;
  }

  async put(key: string, data: Buffer) {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  }

  async get(key: string) {
    return readFile(this.resolve(key));
  }
}

export const storage: FileStorage = new LocalDiskStorage(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));

export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Verifica por contenido (no por extensión) que el archivo sea una imagen permitida. */
export function detectImageType(data: Buffer): string | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length > 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (data.length > 12 && data.subarray(0, 4).toString("ascii") === "RIFF" && data.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return null;
}

export function validateImage(data: Buffer): string {
  if (data.length === 0) throw new ValidationError("El archivo está vacío.");
  if (data.length > MAX_IMAGE_BYTES) throw new ValidationError("La imagen supera los 5 MB.");
  const type = detectImageType(data);
  if (!type) throw new ValidationError("Formato no permitido. Usá JPG, PNG o WEBP.");
  return type;
}

/** Arma una clave de almacenamiento dentro de la carpeta del gimnasio. */
export function buildStorageKey(tenantId: string, folder: string, mimeType: string) {
  const ext = IMAGE_TYPES[mimeType] ?? "bin";
  const now = new Date();
  return `${tenantId}/${folder}/${now.getUTCFullYear()}/${randomToken(16)}.${ext}`;
}
