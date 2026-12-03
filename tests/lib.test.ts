import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyInput, toCents, centsToDecimalString } from "@/lib/money";
import { addMonths, parseCalendarDate, startOfDayInTz, todayInTz, diffDays } from "@/lib/dates";

describe("dinero", () => {
  it("parsea montos con formato argentino", () => {
    expect(parseMoneyInput("35.000")).toBe(3_500_000);
    expect(parseMoneyInput("35000")).toBe(3_500_000);
    expect(parseMoneyInput("35.000,50")).toBe(3_500_050);
    expect(parseMoneyInput("1.250.000")).toBe(125_000_000);
    expect(parseMoneyInput("10.5")).toBe(1050);
    expect(parseMoneyInput("$ 12.000")).toBe(1_200_000);
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("")).toBeNull();
  });
  it("convierte sin errores de redondeo", () => {
    expect(toCents("0.1") + toCents("0.2")).toBe(30);
    expect(centsToDecimalString(4_500_000)).toBe("45000.00");
    expect(centsToDecimalString(-5)).toBe("-0.05");
  });
  it("formatea en pesos", () => {
    expect(formatMoney(45000).replace(/\s/g, " ")).toMatch(/\$ ?45\.000/);
  });
});

describe("fechas", () => {
  it("calcula hoy en la zona del gimnasio", () => {
    // 2026-03-01 02:00 UTC = 2026-02-28 23:00 en Buenos Aires (UTC-3)
    const instant = new Date(Date.UTC(2026, 2, 1, 2, 0));
    expect(todayInTz("America/Argentina/Buenos_Aires", instant).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("calcula el inicio del día local", () => {
    const day = parseCalendarDate("2026-05-10")!;
    expect(startOfDayInTz(day, "America/Argentina/Buenos_Aires").toISOString()).toBe("2026-05-10T03:00:00.000Z");
  });
  it("suma meses respetando fin de mes", () => {
    expect(addMonths(parseCalendarDate("2026-01-31")!, 1).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(addMonths(parseCalendarDate("2026-01-15")!, 1).toISOString().slice(0, 10)).toBe("2026-02-15");
  });
  it("valida fechas", () => {
    expect(parseCalendarDate("2026-02-30")).toBeNull();
    expect(diffDays(parseCalendarDate("2026-01-01")!, parseCalendarDate("2026-01-11")!)).toBe(10);
  });
});

describe("fecha y hora local", () => {
  it("convierte datetime-local de la zona del gimnasio a UTC y vuelve", async () => {
    const { parseLocalDateTime, toInputDateTime } = await import("@/lib/dates");
    const tz = "America/Argentina/Buenos_Aires";
    const instant = parseLocalDateTime("2026-05-10T21:30", tz)!;
    expect(instant.toISOString()).toBe("2026-05-11T00:30:00.000Z");
    expect(toInputDateTime(instant, tz)).toBe("2026-05-10T21:30");
  });
});
