import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/server/auth/guards";
import { rawDb } from "@/server/db/raw";
import { resolvePeriod } from "@/lib/periods";
import { AUDIT_LABELS, auditEntityHref } from "@/config/audit-labels";
import type { AuditAction } from "@/server/audit";
import { PageHeader } from "@/components/ui/page-header";
import { PeriodFilter } from "@/components/ui/period-filter";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Auditoría" };

const PAGE_SIZE = 50;

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}T/.test(s) ? s.slice(0, 10) : s;
}

function Changes({ before, after }: { before: unknown; after: unknown }) {
  const b = (before && typeof before === "object" && !Array.isArray(before) ? before : {}) as Record<string, unknown>;
  const a = (after && typeof after === "object" && !Array.isArray(after) ? after : {}) as Record<string, unknown>;
  if (Array.isArray(before) || Array.isArray(after)) {
    return (
      <p className="text-xs text-zinc-600">
        {show(before)} → {show(after)}
      </p>
    );
  }
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => k !== "days");
  if (!keys.length) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-zinc-600">
      {keys.slice(0, 12).map((k) => (
        <li key={k} className="break-all">
          <span className="font-medium text-zinc-700">{k}:</span> {k in b && <span className="text-red-700 line-through">{show(b[k])}</span>} {k in b && "→ "}
          <span className="text-emerald-700">{show(a[k])}</span>
        </li>
      ))}
    </ul>
  );
}

/** Registro de operaciones sensibles (solo lectura, nunca se edita ni se borra). */
export default async function AuditPage({ searchParams }: PageProps<"/admin/auditoria">) {
  const ctx = await requireStaff("audit.view");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const period = resolvePeriod(sp, ctx.settings.timezone, "semana");
  const page = Number(sp.pagina) || 1;
  const action = sp.accion && sp.accion in AUDIT_LABELS ? sp.accion : undefined;
  const where = { createdAt: { gte: period.start, lt: period.end }, ...(action ? { action } : {}) };
  const [rows, total] = await Promise.all([
    ctx.db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    ctx.db.auditLog.count({ where }),
  ]);
  // Los usuarios son globales: se resuelven por id solo para los que figuran en ESTA página de la auditoría del gimnasio.
  const userIds = [...new Set(rows.map((r) => r.userId).filter((x): x is string => !!x))];
  const [users, employees] = await Promise.all([
    rawDb.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }),
    ctx.db.employee.findMany({ where: { userId: { in: userIds } }, select: { userId: true, firstName: true, lastName: true } }),
  ]);
  const who = (id: string | null) => {
    if (!id) return "Sistema";
    const e = employees.find((x) => x.userId === id);
    if (e) return `${e.firstName} ${e.lastName}`;
    return users.find((u) => u.id === id)?.name ?? "—";
  };
  const qs = new URLSearchParams(Object.entries({ periodo: period.key, desde: sp.desde, hasta: sp.hasta, accion: action }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PageHeader title="Auditoría" description="Quién hizo qué y cuándo. Este registro no se puede modificar." />
      <PeriodFilter
        action="/admin/auditoria"
        period={period}
        extra={
          <label className="text-sm">
            <span className="mb-1 block text-xs font-medium text-zinc-500">Operación</span>
            <select name="accion" defaultValue={action ?? ""} className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-sm">
              <option value="">Todas</option>
              {Object.entries(AUDIT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        }
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="Sin operaciones en el período" />
        ) : (
          <>
            <ul className="divide-y divide-zinc-100">
              {rows.map((r) => {
                const href = auditEntityHref(r.entity, r.entityId);
                return (
                  <li key={r.id} className="px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p>
                        <span className="font-semibold">{AUDIT_LABELS[r.action as AuditAction] ?? r.action}</span>
                        <span className="text-zinc-500"> · {who(r.userId)}</span>
                        {href && (
                          <Link href={href} className="ml-2 text-xs text-zinc-500 underline">
                            ver
                          </Link>
                        )}
                      </p>
                      <span className="tabular text-xs text-zinc-500">
                        {formatDateTime(r.createdAt, ctx.settings.timezone)}
                        {r.ip ? ` · ${r.ip}` : ""}
                      </span>
                    </div>
                    <Changes before={r.before} after={r.after} />
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} href={(n) => `/admin/auditoria?${qs}&pagina=${n}`} />
          </>
        )}
      </Card>
    </>
  );
}
