"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Fingerprint, KeyRound, Loader2 } from "lucide-react";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import {
  passkeyAuthenticateAction,
  passkeyAuthenticationOptionsAction,
  passkeyRegisterAction,
  passkeyRegistrationOptionsAction,
  qrCodesAction,
  unlockWithPasswordAction,
} from "@/app/socio/qr-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

/**
 * QR dinámico del portal (N14).
 * - Se desbloquea con huella / Face ID (o contraseña) y el pase queda SOLO en memoria.
 * - El código cambia cada 30 s en segundo plano: los próximos códigos se piden y se dibujan por adelantado y se
 *   reemplazan en el mismo lugar, sin parpadeo, sin cuenta regresiva y sin volver a pedir la huella.
 * - Si la app queda en segundo plano más de 5 minutos, al volver se pide la huella de nuevo.
 */
const RELOCK_AFTER_HIDDEN_MS = 5 * 60 * 1000;

type Phase = "checking" | "locked" | "verifying" | "password" | "ready";

export function DynamicQr({ biometricRequired, hasPasskey: initialHasPasskey }: { biometricRequired: boolean; hasPasskey: boolean }) {
  const [phase, setPhase] = useState<Phase>(biometricRequired ? "checking" : "ready");
  const [hasPasskey, setHasPasskey] = useState(initialHasPasskey);
  const [canBiometric, setCanBiometric] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);

  const unlock = useRef<string | null>(null);
  const codes = useRef(new Map<number, string>()); // ventana → SVG ya dibujado
  const offset = useRef(0); // reloj del servidor − reloj local
  const windowSec = useRef(30);
  const fetching = useRef(false);
  const autoTried = useRef(false);

  const lock = useCallback(() => {
    unlock.current = null;
    codes.current.clear();
    setSvg(null);
    setPhase("locked");
  }, []);

  /** Pide los próximos códigos y los deja dibujados. */
  const refill = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const res = await qrCodesAction(unlock.current);
      if (res.status === "locked") {
        if (biometricRequired) lock();
        return;
      }
      offset.current = res.serverNow - Date.now();
      windowSec.current = res.windowSeconds;
      for (const c of res.codes) {
        if (!codes.current.has(c.window)) {
          codes.current.set(c.window, await QRCode.toString(c.code, { type: "svg", errorCorrectionLevel: "M", margin: 1 }));
        }
      }
    } catch {
      // Sin conexión: se reintenta en el próximo cambio. Mientras tanto queda el código vigente.
    } finally {
      fetching.current = false;
    }
  }, [biometricRequired, lock]);

  const currentWindow = () => Math.floor((Date.now() + offset.current) / 1000 / windowSec.current);

  // Ciclo de cambio de código: en cada cambio de ventana muestra el próximo ya dibujado y repone la reserva.
  useEffect(() => {
    if (phase !== "ready") return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      const w = currentWindow();
      for (const k of codes.current.keys()) if (k < w) codes.current.delete(k);
      if (![...codes.current.keys()].some((k) => k > w)) await refill();
      const next = codes.current.get(currentWindow());
      if (next) setSvg((prev) => (prev === next ? prev : next));
      if (cancelled) return;
      const ms = windowSec.current * 1000;
      const now = Date.now() + offset.current;
      timer = setTimeout(tick, ms - (now % ms) + 50);
    };
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase, refill]);

  // Volver a bloquear si la app estuvo un rato en segundo plano.
  useEffect(() => {
    if (!biometricRequired) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_HIDDEN_MS) lock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [biometricRequired, lock]);

  const unlocked = useCallback((token: string) => {
    unlock.current = token;
    setError(null);
    setPhase("ready");
  }, []);

  const verifyBiometric = useCallback(async () => {
    setError(null);
    setPhase("verifying");
    try {
      if (hasPasskey) {
        const opts = await passkeyAuthenticationOptionsAction();
        if (!opts.ok) {
          if (opts.code === "NO_PASSKEY") setHasPasskey(false);
          throw new Error(opts.error);
        }
        const res = await passkeyAuthenticateAction(await startAuthentication({ optionsJSON: opts.data }));
        if (!res.ok) throw new Error(res.error);
        unlocked(res.data);
      } else {
        const opts = await passkeyRegistrationOptionsAction();
        if (!opts.ok) throw new Error(opts.error);
        const res = await passkeyRegisterAction(await startRegistration({ optionsJSON: opts.data }));
        if (!res.ok) throw new Error(res.error);
        setHasPasskey(true);
        unlocked(res.data);
      }
    } catch (e) {
      const cancelled = e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError");
      setError(cancelled ? null : e instanceof Error ? e.message : "No se pudo verificar.");
      setPhase("locked");
    }
  }, [hasPasskey, unlocked]);

  // Al abrir: si el celular tiene huella y ya está registrada, se pide directamente.
  useEffect(() => {
    if (!biometricRequired) return;
    let alive = true;
    (async () => {
      const ok = browserSupportsWebAuthn() && (await platformAuthenticatorIsAvailable().catch(() => false));
      if (!alive) return;
      setCanBiometric(ok);
      if (ok && hasPasskey && !autoTried.current) {
        autoTried.current = true;
        void verifyBiometric();
      } else {
        setPhase((p) => (p === "checking" ? (ok ? "locked" : "password") : p));
      }
    })();
    return () => {
      alive = false;
    };
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === "ready") {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="size-56 [&_svg]:size-full" aria-label="Código QR para ingresar" role="img" dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}>
          {svg ? undefined : <div className="grid size-full place-items-center"><Loader2 className="size-8 animate-spin text-zinc-300" /></div>}
        </div>
        <p className="text-center text-xs text-zinc-500">Mostrá este código en recepción para ingresar.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-56 w-full flex-col items-center justify-center gap-3 text-center text-zinc-900">
      {phase === "checking" || phase === "verifying" ? (
        <>
          <Fingerprint className="size-14 animate-pulse text-cyan-600" />
          <p className="text-sm text-zinc-600">Confirmá que sos vos…</p>
        </>
      ) : phase === "password" ? (
        <PasswordUnlock onUnlocked={unlocked} onBack={canBiometric ? () => setPhase("locked") : undefined} />
      ) : (
        <>
          <button type="button" onClick={verifyBiometric} className="grid size-20 place-items-center rounded-full bg-zinc-900 text-cyan-300 shadow active:scale-95" aria-label="Mostrar mi QR con huella o Face ID">
            <Fingerprint className="size-11" />
          </button>
          <p className="text-sm font-semibold">{hasPasskey ? "Tocá para mostrar tu QR" : "Activá la huella o Face ID para mostrar tu QR"}</p>
          {!hasPasskey && <p className="max-w-64 text-xs text-zinc-500">Se configura una sola vez en este celular. Así nadie más puede usar tu QR.</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="button" onClick={() => setPhase("password")} className="text-xs font-medium text-zinc-500 underline">
            Usar mi contraseña
          </button>
        </>
      )}
    </div>
  );
}

function PasswordUnlock({ onUnlocked, onBack }: { onUnlocked: (token: string) => void; onBack?: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="w-full max-w-64 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        const res = await unlockWithPasswordAction(String(new FormData(e.currentTarget).get("password") ?? ""));
        setPending(false);
        if (res.ok) onUnlocked(res.data);
        else setError(res.error);
      }}
    >
      <KeyRound className="mx-auto size-10 text-cyan-600" />
      <p className="text-sm font-semibold">Ingresá tu contraseña para ver tu QR</p>
      <Input name="password" type="password" autoComplete="current-password" required aria-label="Contraseña" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Verificando…" : "Mostrar QR"}
      </Button>
      {onBack && (
        <button type="button" onClick={onBack} className="text-xs font-medium text-zinc-500 underline">
          Usar huella o Face ID
        </button>
      )}
    </form>
  );
}
