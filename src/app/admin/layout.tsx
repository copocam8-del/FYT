import type { Metadata } from "next";
import { after } from "next/server";
import { maybeRunTenantJobs } from "@/server/jobs";
import { requireStaff } from "@/server/auth/guards";
import { visibleNav } from "@/config/navigation";
import { brand } from "@/config/brand";
import { themeVars } from "@/lib/color";
import { AdminSidebar } from "@/components/admin/sidebar";
import { logoutAction } from "@/app/(auth)/actions";

export const metadata: Metadata = {
  title: { default: "Panel", template: `%s · Panel` },
  manifest: "/admin/manifest.webmanifest",
};

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const ctx = await requireStaff();
  // Respaldo del cron: tareas del gimnasio (recargos automáticos) como mucho una vez por hora, después de responder.
  after(() => maybeRunTenantJobs(ctx.tenantId));
  const items = visibleNav(ctx.permissions, ctx.modules);
  return (
    <div style={themeVars(ctx.settings.primaryColor) as React.CSSProperties} className="min-h-dvh bg-zinc-50">
      <AdminSidebar
        items={items}
        gymName={ctx.tenantName}
        gymLogoUrl={ctx.settings.logoFileId ? `/api/files/logo/${ctx.settings.logoFileId}` : null}
        productLogo={brand.logo}
        userName={ctx.employeeName}
        roleName={ctx.roleName}
        logout={logoutAction}
      />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
