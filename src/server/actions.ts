import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { AppError, ValidationError } from "@/server/errors";
import { TenantViolationError } from "@/server/db/tenant";

/** Resultado estándar de una server action usada con useActionState. */
export type ActionState<T = unknown> =
  | { status: "idle" }
  | { status: "success"; message?: string; data?: T }
  | { status: "error"; message: string; fieldErrors?: Record<string, string[]> };

export const idleState: ActionState = { status: "idle" };

/**
 * Ejecuta la lógica de una server action y traduce los errores a un estado mostrable.
 * Los errores de navegación de Next (redirect, notFound, forbidden) se vuelven a lanzar.
 */
export async function runAction<T>(fn: () => Promise<ActionState<T> | void>): Promise<ActionState<T>> {
  try {
    const result = await fn();
    return result ?? { status: "success" };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ValidationError) {
      return { status: "error", message: error.message, fieldErrors: error.fieldErrors };
    }
    if (error instanceof ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of error.issues) {
        const key = issue.path.join(".") || "_";
        (fieldErrors[key] ??= []).push(issue.message);
      }
      return { status: "error", message: "Revisá los datos marcados.", fieldErrors };
    }
    if (error instanceof AppError) return { status: "error", message: error.message };
    if (error instanceof TenantViolationError) {
      console.error(error);
      return { status: "error", message: "Operación no permitida." };
    }
    console.error(error);
    return { status: "error", message: "Ocurrió un error inesperado. Intentá de nuevo." };
  }
}

/**
 * Convierte FormData en un objeto plano (strings), ignorando archivos.
 * El tipo de salida es el que espera el servicio: la validación real la hace su esquema Zod.
 */
export function formToObject<T = Record<string, string>>(formData: FormData): T {
  const obj: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) obj[key] = value;
  }
  return obj as T;
}
