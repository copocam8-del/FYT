"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Dumbbell,
  Home,
  IdCard,
  LogOut,
  Menu,
  Receipt,
  ScanLine,
  Settings,
  Shield,
  Tags,
  TrendingDown,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import type { NavItem } from "@/config/navigation";
import { cn } from "@/lib/cn";

const ICONS: Record<string, LucideIcon> = {
  home: Home,
  scan: ScanLine,
  users: Users,
  receipt: Receipt,
  wallet: Wallet,
  dumbbell: Dumbbell,
  "trending-down": TrendingDown,
  tags: Tags,
  "calendar-check": CalendarCheck,
  "id-card": IdCard,
  settings: Settings,
  shield: Shield,
};

const GROUPS: { key: NavItem["group"]; label: string }[] = [
  { key: "operacion", label: "Operación" },
  { key: "gestion", label: "Gestión" },
  { key: "config", label: "Administración" },
];

type Props = {
  items: NavItem[];
  gymName: string;
  gymLogoUrl: string | null;
  productLogo: string;
  userName: string;
  roleName: string;
  logout: () => Promise<void>;
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {GROUPS.map((g) => {
        const groupItems = items.filter((i) => i.group === g.key);
        if (!groupItems.length) return null;
        return (
          <div key={g.key}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{g.label}</p>
            <ul className="space-y-0.5">
              {groupItems.map((item) => {
                const Icon = ICONS[item.icon] ?? Home;
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active ? "bg-accent text-accent-fg" : "text-zinc-300 hover:bg-white/5 hover:text-white",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <Icon className="size-[18px]" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ gymName, gymLogoUrl, productLogo }: Pick<Props, "gymName" | "gymLogoUrl" | "productLogo">) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      {gymLogoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={gymLogoUrl} alt={gymName} className="size-9 rounded-lg bg-white/10 object-contain" />
      ) : (
        <Image src={productLogo} alt="" width={72} height={30} className="h-7 w-auto" />
      )}
      <span className="truncate font-display text-base font-bold text-white">{gymName}</span>
    </div>
  );
}

function UserBox({ userName, roleName, logout }: Pick<Props, "userName" | "roleName" | "logout">) {
  return (
    <div className="border-t border-white/10 p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-accent/20 text-xs font-bold text-accent">
          {userName
            .split(" ")
            .slice(0, 2)
            .map((w) => w[0])
            .join("")}
        </span>
        <Link href="/admin/cuenta" className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-white">{userName}</span>
          <span className="block truncate text-xs text-zinc-400">{roleName}</span>
        </Link>
        <form action={logout}>
          <button className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white" title="Cerrar sesión" aria-label="Cerrar sesión">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

/** Menú lateral (escritorio) y barra superior con menú deslizable (celular/tablet). */
export function AdminSidebar(props: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const current = props.items.find((i) => isActive(pathname, i.href));

  return (
    <>
      {/* Escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-ink lg:flex">
        <Brand {...props} />
        <NavList items={props.items} pathname={pathname} />
        <UserBox {...props} />
      </aside>

      {/* Celular / tablet */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/10 bg-ink px-3 text-white lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-md p-2 hover:bg-white/10" aria-label="Abrir menú">
          <Menu className="size-5" />
        </button>
        <span className="truncate font-display font-bold">{current?.label ?? props.gymName}</span>
        <Link href="/admin/acceso" className="ml-auto rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg">
          <ScanLine className="mr-1 inline size-4" />
          Ingreso
        </Link>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-ink shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand {...props} />
              <button onClick={() => setOpen(false)} className="rounded-md p-2 text-zinc-400 hover:bg-white/10" aria-label="Cerrar menú">
                <X className="size-5" />
              </button>
            </div>
            <NavList items={props.items} pathname={pathname} onNavigate={() => setOpen(false)} />
            <UserBox {...props} />
          </aside>
        </div>
      )}
    </>
  );
}
