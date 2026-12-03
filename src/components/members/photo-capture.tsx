"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, RefreshCw, Upload, X } from "lucide-react";
import type { ActionState } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

const SIZE = 640;

/** Recorta al centro en cuadrado y comprime a JPEG (fotos livianas y uniformes). */
function toSquareJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const side = Math.min(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  g.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la imagen"))), "image/jpeg", 0.85));
}

type Props = {
  upload: (formData: FormData) => Promise<ActionState>;
  autoOpen?: boolean;
  label?: string;
};

/**
 * Toma la foto del socio con la cámara (webcam de recepción o celular) o desde un archivo.
 * Sin reconocimiento facial: solo captura la imagen.
 */
export function PhotoCapture({ upload, autoOpen, label = "Tomar foto" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(!!autoOpen);
  const [preview, setPreview] = useState<{ url: string; blob: Blob } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!open || preview) return;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setError(null);
      } catch {
        setError("No se pudo acceder a la cámara. Revisá los permisos del navegador o subí una foto desde un archivo.");
      }
    })();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, preview]);

  const close = () => {
    stopCamera();
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
    setOpen(false);
    setError(null);
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const blob = await toSquareJpeg(video, video.videoWidth, video.videoHeight);
    stopCamera();
    setPreview({ url: URL.createObjectURL(blob), blob });
  };

  const fromFile = async (file: File) => {
    try {
      const bitmap = await createImageBitmap(file);
      const blob = await toSquareJpeg(bitmap, bitmap.width, bitmap.height);
      stopCamera();
      setOpen(true);
      setPreview({ url: URL.createObjectURL(blob), blob });
    } catch {
      setError("No se pudo leer la imagen. Probá con otra (JPG o PNG).");
      setOpen(true);
    }
  };

  const save = () => {
    if (!preview) return;
    const fd = new FormData();
    fd.append("photo", preview.blob, "foto.jpg");
    startTransition(async () => {
      const res = await upload(fd);
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      close();
      router.refresh();
    });
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
          <Camera className="size-4" /> {label}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload className="size-4" /> Subir archivo
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="user"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) fromFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-4 sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Foto del socio</h2>
              <button onClick={close} className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100" aria-label="Cerrar">
                <X className="size-5" />
              </button>
            </div>
            {error && <Alert tone="error" className="mb-3">{error}</Alert>}
            <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-xl bg-zinc-900">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt="Vista previa" className="size-full object-cover" />
              ) : (
                <>
                  <video ref={videoRef} playsInline muted className="size-full scale-x-[-1] object-cover" />
                  <div className="pointer-events-none absolute inset-8 rounded-full border-2 border-dashed border-white/50" />
                </>
              )}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {preview ? (
                <>
                  <Button variant="secondary" onClick={() => setPreview(null)} disabled={pending}>
                    <RefreshCw className="size-4" /> Repetir
                  </Button>
                  <Button onClick={save} disabled={pending}>
                    {pending ? "Guardando…" : "Usar esta foto"}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => fileRef.current?.click()}>
                    <Upload className="size-4" /> Archivo
                  </Button>
                  <Button onClick={capture} disabled={!!error}>
                    <Camera className="size-4" /> Capturar
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
