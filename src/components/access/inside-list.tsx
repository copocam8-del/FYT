"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import type { ActionState } from "@/server/actions";
import { Avatar } from "@/components/ui/avatar";

type Person = { logId: string; memberId: string; name: string; photoId: string | null; since: string };

export function InsideList({ people, checkOut }: { people: Person[]; checkOut: (logId: string) => Promise<ActionState> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!people.length) return <p className="px-5 py-4 text-sm text-zinc-500">No hay nadie adentro.</p>;
  return (
    <ul className="max-h-[420px] divide-y divide-zinc-100 overflow-y-auto">
      {people.map((p) => (
        <li key={p.logId} className="flex items-center gap-3 px-5 py-2">
          <Avatar photoId={p.photoId} name={p.name} size="xs" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</span>
          <span className="text-xs text-zinc-500">desde {p.since}</span>
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                await checkOut(p.logId);
                router.refresh();
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium hover:bg-zinc-50"
          >
            <LogOut className="size-3" /> Salida
          </button>
        </li>
      ))}
    </ul>
  );
}
