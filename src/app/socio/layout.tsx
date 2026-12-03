import type { Metadata, Viewport } from "next";
import { after } from "next/server";
import { maybeRunTenantJobs } from "@/server/jobs";
import Link from "next/link";
import Image from "next/image";
import { Bell } from "lucide-react";
import { requireMember } from "@/server/auth/guards";
import { themeVars } from "@/lib/color";
import { brand } from "@/config/brand";
import { BottomNav } from "@/components/portal/bottom-nav";

export const metadata: Metadata = {
  title: { default: "Mi gimnasio", template: "%s · Mi gimnasio" },
  manifest: "/socio/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#0A0A0A" };

/**
 * Portal del socio: SIEMPRE formato celular. En desktop queda angosto y centrado (sección 3.B).
 */
export default async function MemberLayout({ children }: LayoutProps<"/socio">) {
  const ctx = await requireMember();
  // Respaldo del cron: tareas del gimnasio (recargos automáticos) como mucho una vez por hora, después de responder.
  after(() => maybeRunTenantJobs(ctx.tenantId));
  const unread = await ctx.db.notification.count({ where: { memberId: ctx.memberId, readAt: null } });
  const logo = ctx.settings.logoFileId ? `/api/files/logo/${ctx.settings.logoFileId}` : null;
  return (
    <div style={themeVars(ctx.settings.primaryColor) as React.CSSProperties} className="min-h-dvh bg-zinc-200/60">
      <div className="mx-auto min-h-dvh max-w-md bg-zinc-50 shadow-xl shadow-black/5">
        <header className="sticky top-0 z-20 flex items-center gap-3 bg-ink px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-8 rounded-lg bg-white object-contain" />
          ) : (
            <Image src={brand.logo} alt="" width={32} height={32} className="size-8 rounded-lg object-contain" />
          )}
          <span className="min-w-0 flex-1 truncate font-display text-lg font-bold">{ctx.tenantName}</span>
          <Link href="/socio/avisos" className="relative rounded-full p-2 hover:bg-white/10" aria-label={`Avisos${unread ? ` (${unread} sin leer)` : ""}`}>
            <Bell className="size-5" />
            {unread > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-accent-fg">{unread > 9 ? "9+" : unread}</span>}
          </Link>
        </header>
        <main className="px-4 pb-28 pt-4">{children}</main>
        <BottomNav />
      </div>
    </div>
  );
}
