import type { Metadata } from "next";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Términos y condiciones" };

// [REVISAR] Texto base provisorio: debe revisarlo un abogado antes de usar el producto con clientes reales.
export default function TermsPage() {
  return (
    <>
      <h1>Términos y condiciones de uso</h1>
      <p className="text-xs text-zinc-500">Versión provisoria.</p>
      <p>
        {brand.name} es una plataforma que los gimnasios usan para gestionar a sus socios. Al activar tu cuenta aceptás usarla de buena fe y solo para consultar tu
        propia información.
      </p>
      <h2>Tu cuenta</h2>
      <ul>
        <li>La cuenta es personal. No compartas tu contraseña ni tu código QR de ingreso.</li>
        <li>Tu gimnasio crea y administra tu ficha. Si algún dato es incorrecto, pedile que lo corrija.</li>
        <li>El gimnasio puede suspender tu acceso al portal según sus propias reglas.</li>
      </ul>
      <h2>Membresías y pagos</h2>
      <p>Las condiciones de los planes, precios, vencimientos y reglas de acceso las define cada gimnasio. {brand.name} solo muestra esa información.</p>
      <h2>Responsabilidad</h2>
      <p>Hacemos lo posible para que el servicio funcione sin interrupciones, pero puede haber cortes por mantenimiento o causas ajenas.</p>
    </>
  );
}
