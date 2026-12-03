import type { ActionState } from "@/server/actions";
import { Alert } from "./alert";

/** Muestra el resultado de una server action. */
export function FormMessage({ state }: { state: ActionState }) {
  if (state.status === "error") return <Alert tone="error">{state.message}</Alert>;
  if (state.status === "success" && state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}
