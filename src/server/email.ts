/**
 * Envío de emails.
 *
 * Interfaz única para todo el sistema. Hoy usa una implementación de consola (desarrollo):
 * el contenido se imprime en la terminal del servidor. Para producción hay que conectar un proveedor
 * (Resend, Amazon SES, SMTP...) implementando `EmailTransport` — ver docs/DECISIONES.md y RESUMEN.md.
 */
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  /** Gimnasio que envía (para el remitente y la auditoría). */
  fromName?: string;
};

export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

class ConsoleTransport implements EmailTransport {
  async send(message: EmailMessage) {
    if (process.env.NODE_ENV === "test") return;
    console.info(`\n[email] Para: ${message.to}\n[email] Asunto: ${message.subject}\n${message.text}\n`);
  }
}

let transport: EmailTransport = new ConsoleTransport();

/** Permite reemplazar el transporte (tests o proveedor real). */
export function setEmailTransport(t: EmailTransport) {
  transport = t;
}

/** true si hay un proveedor real configurado (si no, la UI muestra los links para copiarlos). */
export function isEmailConfigured(): boolean {
  return !(transport instanceof ConsoleTransport);
}

export async function sendEmail(message: EmailMessage) {
  await transport.send(message);
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}
