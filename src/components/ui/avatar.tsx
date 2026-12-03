import { cn } from "@/lib/cn";

const sizes = { xs: "size-8 text-xs", sm: "size-10 text-sm", md: "size-14 text-base", lg: "size-24 text-2xl", xl: "size-36 text-4xl" };

/**
 * Foto del socio (servida por /api/files con control de acceso) o sus iniciales.
 */
export function Avatar({ photoId, name, size = "sm", className }: { photoId?: string | null; name: string; size?: keyof typeof sizes; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return photoId ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/files/photo/${photoId}`}
      alt={name}
      className={cn("shrink-0 rounded-full bg-zinc-200 object-cover", sizes[size], className)}
      loading="lazy"
    />
  ) : (
    <span className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-900 font-semibold text-accent", sizes[size], className)} aria-label={name}>
      {initials || "?"}
    </span>
  );
}
