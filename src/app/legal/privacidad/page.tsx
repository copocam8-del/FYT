import type { Metadata } from "next";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: "Política de privacidad" };

// [REVISAR] Texto base provisorio (Ley 25.326 de Protección de Datos Personales): requiere revisión legal.
export default function PrivacyPage() {
  return (
    <>
      <h1>Política de privacidad</h1>
      <p className="text-xs text-zinc-500">Versión provisoria.</p>
      <p>
        Tu gimnasio es el responsable de tus datos personales. {brand.name} los procesa por cuenta del gimnasio y solo para prestarle el servicio.
      </p>
      <h2>Qué datos se guardan</h2>
      <ul>
        <li>Datos de identificación y contacto (nombre, DNI, teléfono, email, dirección).</li>
        <li>Tu fotografía, para que el personal pueda verificar tu identidad al ingresar.</li>
        <li>Membresías, pagos, asistencias y rutinas.</li>
        <li>Datos de salud y contacto de emergencia, si los informás.</li>
      </ul>
      <h2>Para qué se usan</h2>
      <p>Para controlar el acceso, administrar tu membresía y tus pagos, y comunicarte información del gimnasio. No se venden ni se comparten con terceros para publicidad.</p>
      <h2>Separación entre gimnasios</h2>
      <p>Cada gimnasio solo ve la información de sus propios socios. Si sos socio de más de un gimnasio, cada uno ve únicamente lo suyo.</p>
      <h2>Tus derechos</h2>
      <p>
        Podés pedir acceso, rectificación o supresión de tus datos a tu gimnasio (Ley 25.326). Por obligaciones contables, algunos registros (por ejemplo, pagos) se
        conservan aunque des de baja tu membresía.
      </p>
    </>
  );
}
