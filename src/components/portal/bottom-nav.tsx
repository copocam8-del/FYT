"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, CreditCard, Dumbbell, Home, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/socio", label: "Inicio", icon: Home },
  { href: "/socio/rutina", label: "Rutina", icon: Dumbbell },
  { href: "/socio/pagos", label: "Pagos", icon: CreditCard },
  { href: "/socio/asistencias", label: "Visitas", icon: CalendarCheck },
  { href: "/socio/cuenta", label: "Cuenta", icon: UserRound },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Secciones">
      <ul className="grid grid-cols-5">
        {ITEMS.map((it) => {
          const active = it.href === "/socio" ? path === "/socio" : path.startsWith(it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-ink" : "text-zinc-400")} aria-current={active ? "page" : undefined}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition", active && "bg-accent text-accent-fg")}>
                  <it.icon className="size-5" />
                </span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
