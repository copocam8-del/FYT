"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import jsQR from "jsqr";
import { Camera, CameraOff, LogIn, LogOut, Search, ShieldAlert, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import type { ActionState } from "@/server/actions";
import type { CheckInCard } from "@/server/modules/access/service";
import type { SearchResult } from "@/app/admin/acceso/actions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Props = {
  scan: (raw: string) => Promise<ActionState<CheckInCard>>;
  checkInMember: (memberId: string) => Promise<ActionState<CheckInCard>>;
  search: (q: string) => Promise<SearchResult[]>;
  override: (logId: string, reason: string) => Promise<ActionState>;
  canOverride: boolean;
  canCollect: boolean;
  timezone: string;
  currency: string;
};

type BarcodeDetectorLike = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/** Pitido corto: agudo = OK, grave = advertencia/denegado (feedback sin mirar la pantalla). */
function beep(kind: "ok" | "warn" | "deny") {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = kind === "ok" ? 1046 : kind === "warn" ? 660 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === "deny" ? 0.45 : 0.15));
    osc.onended = () => ctx.close();
  } catch {
    /* sin audio */
  }
}

export function Reception(props: Props) {
  const router = useRouter();
  const [card, setCard] = useState<CheckInCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [cameraOn, setCameraOn] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const wedgeRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastCode = useRef<{ code: string; at: number } | null>(null);
  const busy = useRef(false);

  const handleResult = useCallback(
    (res: ActionState<CheckInCard>) => {
      if (res.status === "success" && res.data) {
        setCard(res.data);
        setError(null);
        beep(res.data.kind === "DENIED" ? "deny" : res.data.status.color === "green" || res.data.kind === "EXIT" ? "ok" : "warn");
        router.refresh();
      } else if (res.status === "error") {
        setError(res.message);
        setCard(null);
        beep("deny");
      }
    },
    [router],
  );

  const submitCode = useCallback(
    (raw: string) => {
      const code = raw.trim();
      if (!code || busy.current) return;
      const now = Date.now();
      // Evita registrar dos veces el mismo QR si queda frente a la cámara.
      if (lastCode.current && lastCode.current.code === code && now - lastCode.current.at < 5000) return;
      lastCode.current = { code, at: now };
      busy.current = true;
      startTransition(async () => {
        handleResult(await props.scan(code));
        busy.current = false;
      });
    },
    [handleResult, props],
  );

  const checkInById = (memberId: string) => {
    setResults([]);
    setQuery("");
    startTransition(async () => handleResult(await props.checkInMember(memberId)));
  };

  // Búsqueda por nombre / DNI con espera corta mientras se escribe.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const t = setTimeout(async () => setResults(await props.search(q)), 250);
    return () => clearTimeout(t);
  }, [query, props]);

  // Mantiene el foco en el campo del lector USB (funciona como teclado) cuando no se está buscando.
  useEffect(() => {
    const focus = () => {
      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body) wedgeRef.current?.focus();
    };
    focus();
    const id = setInterval(focus, 1500);
    return () => clearInterval(id);
  }, []);

  // Escaneo con cámara: BarcodeDetector nativo si existe; si no, jsQR.
  useEffect(() => {
    if (!cameraOn) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
    const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;

    const tick = async () => {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2 && !busy.current) {
        try {
          if (detector) {
            const codes = await detector.detect(video);
            if (codes[0]?.rawValue) submitCode(codes[0].rawValue);
          } else if (g) {
            const w = 480;
            const h = Math.round((video.videoHeight / video.videoWidth) * w) || 360;
            canvas.width = w;
            canvas.height = h;
            g.drawImage(video, 0, 0, w, h);
            const img = g.getImageData(0, 0, w, h);
            const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
            if (code?.data) submitCode(code.data);
          }
        } catch {
          /* cuadro ilegible: seguir */
        }
      }
      raf = window.setTimeout(() => requestAnimationFrame(tick), 180) as unknown as number;
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        tick();
      } catch {
        setError("No se pudo usar la cámara. Revisá los permisos o usá el lector / la búsqueda.");
        setCameraOn(false);
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, submitCode]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* Entrada: cámara, lector y búsqueda */}
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl bg-ink text-white">
          <div className="relative aspect-[4/3] w-full bg-black">
            {cameraOn ? (
              <>
                <video ref={videoRef} playsInline muted className="size-full object-cover" />
                <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-accent/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                  <div className="h-0.5 w-full animate-[scanline_1.6s_ease-in-out_infinite_alternate] bg-accent shadow-[0_0_12px_var(--accent)]" />
                </div>
              </>
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
                <Camera className="size-10 text-accent" />
                <p className="text-sm text-zinc-300">Escaneá el QR con la cámara o con un lector USB.</p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 p-3">
            <Button variant={cameraOn ? "secondary" : "primary"} onClick={() => setCameraOn((v) => !v)}>
              {cameraOn ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
              {cameraOn ? "Apagar cámara" : "Usar cámara"}
            </Button>
            <form
              className="flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                const v = wedgeRef.current?.value ?? "";
                if (wedgeRef.current) wedgeRef.current.value = "";
                submitCode(v);
              }}
            >
              <input
                ref={wedgeRef}
                aria-label="Código del lector QR"
                placeholder="Lector USB listo…"
                autoComplete="off"
                className="h-10 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-accent focus:outline-none"
              />
            </form>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
          <label htmlFor="reception-search" className="mb-2 block text-sm font-semibold text-zinc-700">
            Sin celular: buscar por nombre o DNI
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              id="reception-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej.: Pérez o 30123456"
              autoComplete="off"
              className="h-11 w-full rounded-lg border border-zinc-300 pl-9 pr-3 text-[15px] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>
          {query.trim().length >= 2 && results.length > 0 && (
            <ul className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => checkInById(r.id)}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-zinc-50"
                    disabled={pending}
                  >
                    <Avatar photoId={r.photoId} name={r.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.name}</span>
                      <span className="block text-xs text-zinc-500">
                        DNI {r.dni} · N.º {r.number}
                        {r.inactive && " · dado de baja"}
                      </span>
                    </span>
                    <LogIn className="size-4 text-zinc-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Resultado */}
      <div aria-live="polite">
        {error ? (
          <div className="flex h-full min-h-72 flex-col items-center justify-center rounded-2xl border-2 border-red-300 bg-red-50 p-6 text-center">
            <ShieldAlert className="size-12 text-red-500" />
            <p className="mt-3 text-lg font-semibold text-red-800">{error}</p>
          </div>
        ) : card ? (
          <ResultCard card={card} {...props} onOverridden={() => router.refresh()} />
        ) : (
          <div className="flex h-full min-h-72 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 bg-white p-6 text-center text-zinc-500">
            <Users className="size-12 text-zinc-300" />
            <p className="mt-3 font-medium">Esperando al próximo socio…</p>
            <p className="text-sm">Acá vas a ver su foto, estado y deuda.</p>
          </div>
        )}
      </div>
    </div>
  );
}

const COLOR_STYLES = {
  green: { band: "bg-emerald-500", ring: "border-emerald-400", text: "text-emerald-700", icon: ShieldCheck },
  yellow: { band: "bg-amber-400", ring: "border-amber-400", text: "text-amber-700", icon: TriangleAlert },
  red: { band: "bg-red-500", ring: "border-red-500", text: "text-red-700", icon: ShieldAlert },
};

function ResultCard({ card, override, canOverride, canCollect, timezone, currency, onOverridden }: { card: CheckInCard; onOverridden: () => void } & Props) {
  const [pending, start] = useTransition();
  const [overridden, setOverridden] = useState(false);
  const color = card.kind === "EXIT" ? "green" : overridden ? "yellow" : card.status.color;
  const style = COLOR_STYLES[color];
  const Icon = card.kind === "EXIT" ? LogOut : style.icon;
  const money = (cents: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
  const date = (d: Date | string | null | undefined) =>
    d ? new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(d)) : "—";
  const dateTime = (d: Date | string | null | undefined) =>
    d ? new Intl.DateTimeFormat("es-AR", { timeZone: timezone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d)) : "—";
  const headline =
    card.kind === "EXIT" ? "Salida registrada" : card.kind === "DENIED" && !overridden ? "Ingreso denegado" : card.status.access.result === "WARNED" || overridden ? "Ingreso con advertencia" : "Ingreso registrado";

  return (
    <div className={cn("overflow-hidden rounded-2xl border-2 bg-white shadow-lg", style.ring)}>
      <div className={cn("flex items-center gap-2 px-5 py-3 text-white", style.band, color === "yellow" && "text-zinc-900")}>
        <Icon className="size-6" />
        <p className="font-display text-xl font-bold">{headline}</p>
        <span className="ml-auto text-sm opacity-80">{dateTime(card.at)}</span>
      </div>
      <div className="flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-start">
        <Avatar photoId={card.member.photoId} name={`${card.member.firstName} ${card.member.lastName}`} size="xl" className="size-40 text-5xl" />
        <div className="w-full min-w-0 flex-1 space-y-3">
          <div>
            <p className="font-display text-2xl font-bold leading-tight">
              {card.member.firstName} {card.member.lastName}
            </p>
            <p className="text-sm text-zinc-500">
              N.º {card.member.number} · DNI {card.member.dni}
            </p>
          </div>
          <p className={cn("text-lg font-semibold", style.text)}>{card.kind === "EXIT" ? "¡Hasta la próxima!" : card.status.label}</p>
          {card.status.access.reason && card.kind !== "EXIT" && <p className="text-sm text-zinc-600">{card.status.access.reason}</p>}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Item label="Membresía" value={card.status.current?.planName ?? card.status.latest?.planName ?? "Sin plan"} />
            <Item label="Vence" value={date(card.status.latest?.endDate)} />
            <Item label="Deuda vencida" value={card.status.overdueCents > 0 ? money(card.status.overdueCents) : "Sin deuda"} danger={card.status.overdueCents > 0} />
            <Item label="Saldo total" value={card.balanceCents > 0 ? money(card.balanceCents) : card.balanceCents < 0 ? `${money(-card.balanceCents)} a favor` : "$ 0"} />
            <Item label="Último pago" value={card.lastPayment ? `${money(Math.round(Number(card.lastPayment.amount) * 100))} · ${dateTime(card.lastPayment.paidAt)}` : "—"} />
            <Item label="Último ingreso" value={dateTime(card.lastVisit)} />
          </dl>
          {card.occupancy && (
            <p className="text-sm text-zinc-500">
              Adentro ahora: <strong>{card.occupancy.inside}</strong>
              {card.occupancy.capacity ? ` de ${card.occupancy.capacity} (${Math.round((card.occupancy.inside / card.occupancy.capacity) * 100)}%)` : ""}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href={`/admin/socios/${card.member.id}`} className="inline-flex h-9 items-center rounded-lg border border-zinc-300 px-3 text-sm font-semibold hover:bg-zinc-50">
              Ver ficha
            </Link>
            {canCollect && (card.status.overdueCents > 0 || card.status.state === "EXPIRED") && (
              <Link href={`/admin/socios/${card.member.id}?tab=cuenta`} className="inline-flex h-9 items-center rounded-lg bg-accent px-3 text-sm font-semibold text-accent-fg">
                Cobrar / renovar
              </Link>
            )}
            {card.kind === "DENIED" && canOverride && card.logId && !overridden && (
              <Button
                variant="secondary"
                size="sm"
                className="h-9"
                disabled={pending}
                onClick={() => {
                  const reason = window.prompt("Motivo para permitir el ingreso:");
                  if (!reason) return;
                  start(async () => {
                    const res = await override(card.logId!, reason);
                    if (res.status === "success") {
                      setOverridden(true);
                      onOverridden();
                    }
                  });
                }}
              >
                Permitir igual
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Item({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={cn("truncate font-medium", danger && "text-red-600")}>{value}</dd>
    </div>
  );
}
