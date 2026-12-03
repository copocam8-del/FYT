import Link from "next/link";
import { brand } from "@/config/brand";

export default function LegalLayout({ children }: LayoutProps<"/legal">) {
  return (
    <div className="min-h-dvh bg-white">
      <div className="mx-auto max-w-2xl px-5 py-10">
        <Link href="/" className="font-display text-lg font-bold">
          {brand.name}
        </Link>
        <article className="prose-legal mt-6 space-y-4 text-sm leading-relaxed text-zinc-700 [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-zinc-900 [&_h2]:mt-6 [&_h2]:font-semibold [&_h2]:text-zinc-900 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </article>
      </div>
    </div>
  );
}
