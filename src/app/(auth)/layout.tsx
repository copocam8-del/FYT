import Image from "next/image";
import { brand } from "@/config/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-ink px-4 py-10 text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, var(--accent) 0%, transparent 65%)" }}
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center">
          <Image src={brand.logo} alt={brand.name} width={220} height={92} priority className="h-auto w-48" />
          <p className="mt-2 text-sm text-zinc-400">{brand.tagline}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-6 shadow-2xl backdrop-blur">{children}</div>
      </div>
    </div>
  );
}
