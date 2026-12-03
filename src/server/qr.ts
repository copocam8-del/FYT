import QRCode from "qrcode";
import { qrPayload } from "@/server/modules/access/service";

/** SVG del QR personal del socio (se genera en el servidor; el token nunca se expone a otros socios). */
export async function memberQrSvg(qrToken: string, opts: { dark?: string; light?: string } = {}) {
  return QRCode.toString(qrPayload(qrToken), {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    color: { dark: opts.dark ?? "#000000", light: opts.light ?? "#ffffff" },
  });
}
