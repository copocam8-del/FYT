import Link from "next/link";
import { buttonClass } from "./button";

export function Pagination({ page, pageSize, total, href }: { page: number; pageSize: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-zinc-600" aria-label="Paginación">
      <span>
        Página {page} de {pages} · {total} resultados
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link className={buttonClass("secondary", "sm")} href={href(page - 1)}>
            Anterior
          </Link>
        )}
        {page < pages && (
          <Link className={buttonClass("secondary", "sm")} href={href(page + 1)}>
            Siguiente
          </Link>
        )}
      </div>
    </nav>
  );
}
