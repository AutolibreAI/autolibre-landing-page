"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { prepareQuotePhoto } from "@/lib/image-resize";

/** Mismo tope que `problemPhotoFileIds` en el backend (`MAX_PROBLEM_PHOTOS`). */
export const MAX_QUOTE_PHOTOS = 6;

export type QuotePhotoStatus = "uploading" | "uploaded" | "failed";

export interface QuotePhoto {
  readonly localId: string;
  readonly previewUrl: string;
  readonly status: QuotePhotoStatus;
  readonly fileId: string | null;
  readonly error: string | null;
}

interface InFlight {
  readonly controller: AbortController;
}

function newLocalId(): string {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

/**
 * Cola de subida de fotos del pedido, una por `localId`. Cada foto sube sola
 * apenas se elige (no espera al submit): se sube a `/api/presupuesto/fotos`
 * (el proxy del único upload público del backend) y el `fileId` que vuelve es
 * lo que viaja en `problemPhotoFileIds`.
 *
 * El submit del form tiene que esperar a que `isUploading` sea `false`: un
 * pedido no puede salir con una foto todavía subiendo, porque su `fileId`
 * todavía no existe.
 *
 * `messages` viene del copy (`taller.contact.fotos.errors`): el hook es
 * client y no importa `lib/content`, igual que el resto del módulo.
 */
export function useQuotePhotos(messages: {
  readonly uploadFailed: string;
  readonly tooLarge: string;
}) {
  const [photos, setPhotos] = useState<QuotePhoto[]>([]);
  /**
   * Espejo de qué fotos hay (no de su estado de subida), para que `addFiles`
   * y `remove` decidan sin leer adentro de un updater. Lo mantienen al día
   * `addFiles`, `remove` y `reset`, los únicos que agregan o sacan fotos.
   */
  const photosRef = useRef<readonly QuotePhoto[]>([]);
  const inFlightRef = useRef<Map<string, InFlight>>(new Map());
  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(
    () => () => {
      inFlightRef.current.forEach((entry) => entry.controller.abort());
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  const upload = useCallback(async (localId: string, file: File) => {
    const controller = new AbortController();
    inFlightRef.current.set(localId, { controller });

    try {
      const prepared = await prepareQuotePhoto(file);
      const body = new FormData();
      body.set("file", prepared, prepared.name);

      const response = await fetch("/api/presupuesto/fotos", {
        method: "POST",
        body,
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as {
        fileId?: unknown;
        error?: unknown;
      } | null;

      if (!response.ok || typeof data?.fileId !== "string") {
        setPhotos((current) =>
          current.map((photo) =>
            photo.localId === localId
              ? {
                  ...photo,
                  status: "failed",
                  // Un 413 sin JSON lo corta la plataforma (límite de body
                  // de Vercel) antes de llegar al proxy.
                  error:
                    typeof data?.error === "string"
                      ? data.error
                      : response.status === 413
                        ? messages.tooLarge
                        : messages.uploadFailed,
                }
              : photo,
          ),
        );
        return;
      }

      setPhotos((current) =>
        current.map((photo) =>
          photo.localId === localId
            ? { ...photo, status: "uploaded", fileId: data.fileId as string, error: null }
            : photo,
        ),
      );
    } catch {
      if (controller.signal.aborted) return;
      setPhotos((current) =>
        current.map((photo) =>
          photo.localId === localId
            ? { ...photo, status: "failed", error: messages.uploadFailed }
            : photo,
        ),
      );
    } finally {
      inFlightRef.current.delete(localId);
    }
  }, [messages]);

  /**
   * Los efectos (preview `blob:` y subida) van FUERA del updater de
   * `setPhotos`: React puede correr un updater dos veces (StrictMode) o
   * diferirlo al próximo render. Diferido, leía un `FileList` que el input ya
   * había vaciado (`value = ""`), y la foto nunca se agregaba (pasaba al
   * agregar otra después de quitar una). Por eso los archivos se copian a un
   * array acá mismo, en el momento del evento.
   */
  const addFiles = useCallback(
    (files: FileList | readonly File[]) => {
      const room = MAX_QUOTE_PHOTOS - photosRef.current.length;
      if (room <= 0) return;

      const added: QuotePhoto[] = Array.from(files)
        .filter((file) => file.type.startsWith("image/"))
        .slice(0, room)
        .map((file) => {
          const localId = newLocalId();
          const previewUrl = URL.createObjectURL(file);
          previewUrlsRef.current.add(previewUrl);
          void upload(localId, file);
          return { localId, previewUrl, status: "uploading", fileId: null, error: null };
        });
      if (added.length === 0) return;

      photosRef.current = [...photosRef.current, ...added];
      setPhotos((current) => [...current, ...added]);
    },
    [upload],
  );

  const remove = useCallback((localId: string) => {
    inFlightRef.current.get(localId)?.controller.abort();
    inFlightRef.current.delete(localId);

    const target = photosRef.current.find((photo) => photo.localId === localId);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
      previewUrlsRef.current.delete(target.previewUrl);
    }
    photosRef.current = photosRef.current.filter((photo) => photo.localId !== localId);
    setPhotos((current) => current.filter((photo) => photo.localId !== localId));
  }, []);

  /** Vuelve todo a cero: para cuando el módulo reinicia tras un envío. */
  const reset = useCallback(() => {
    inFlightRef.current.forEach((entry) => entry.controller.abort());
    inFlightRef.current.clear();
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    photosRef.current = [];
    setPhotos([]);
  }, []);

  const isUploading = photos.some((photo) => photo.status === "uploading");
  const fileIds = photos
    .filter((photo) => photo.status === "uploaded" && photo.fileId)
    .map((photo) => photo.fileId as string);

  return { photos, addFiles, remove, reset, isUploading, fileIds };
}
