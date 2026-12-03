import { requireStaff } from "@/server/auth/guards";
import { paymentsWhere } from "@/server/modules/billing/payments-query";
import { resolvePeriod } from "@/lib/periods";
import { csvResponse, toCsv } from "@/server/csv";
import { formatDateTime, toInputDate } from "@/lib/dates";
import { toNumber } from "@/lib/money";

export async function GET(req: Request) {
  const ctx = await requireStaff("reports.view");
  // N9: exportar los cobros de un período es un informe financiero.
  if (!ctx.permissions.has("finance.totals")) return new Response("No tenés permiso para ver totales financieros.", { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const period = resolvePeriod(sp, ctx.settings.timezone, "mes");
  const rows = await ctx.db.payment.findMany({
    where: paymentsWhere(period, sp.medio || undefined),
    orderBy: { paidAt: "asc" },
    include: { member: true, method: true },
  });
  const csv = toCsv(
    ["Recibo", "Fecha", "Socio N.º", "Apellido", "Nombre", "DNI", "Medio", "Importe", "Estado", "Referencia"],
    rows.map((p) => [
      p.receiptNumber,
      formatDateTime(p.paidAt, ctx.settings.timezone),
      p.member.number,
      p.member.lastName,
      p.member.firstName,
      p.member.dni,
      p.method.name,
      toNumber(p.amount),
      p.status === "VOIDED" ? "Anulado" : "Válido",
      p.reference ?? "",
    ]),
  );
  return csvResponse(`cobros_${toInputDate(period.fromDate)}_${toInputDate(period.toDate)}.csv`, csv);
}
