import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { LogOut } from "lucide-react";
import { requirePlatformAdmin } from "@/server/auth/guards";
import { logoutAction } from "@/app/(auth)/actions";
import { brand } from "@/config/brand";

export const metadata: Metadata = { title: { default: "Plataforma", template: "%s · Plataforma" } };

export default async function PlatformLayout({ children }: LayoutProps<"/plataforma">) {
  const admin = await requirePlatformAdmin();
  return (
    <div className="min-h-dvh bg-zinc-50">
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Image src={brand.logo} alt="" width={28} height={28} className="size-7 object-contain" />
          <Link href="/plataforma" className="font-display text-lg font-bold">
            {brand.name} <span className="font-sans text-sm font-normal text-zinc-400">· Administración central</span>
          </Link>
          <span className="ml-auto hidden text-sm text-zinc-400 sm:block">{admin.email}</span>
          <form action={logoutAction}>
            <button className="rounded-lg p-2 hover:bg-white/10" aria-label="Cerrar sesión">
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
