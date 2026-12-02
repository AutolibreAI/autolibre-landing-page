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
 */
export function useQuotePhotos() {
  const [photos, setPhotos] = useState<QuotePhoto[]>([]);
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
                  error:
                    typeof data?.error === "string"
                      ? data.error
                      : "No pudimos subir esta foto.",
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
            ? { ...photo, status: "failed", error: "No pudimos subir esta foto." }
            : photo,
        ),
      );
    } finally {
      inFlightRef.current.delete(localId);
    }
  }, []);

  const addFiles = useCallback(
    (files: FileList | readonly File[]) => {
      setPhotos((current) => {
        const room = MAX_QUOTE_PHOTOS - current.length;
        if (room <= 0) return current;

        const accepted = Array.from(files)
          .filter((file) => file.type.startsWith("image/"))
          .slice(0, room);

        const added = accepted.map((file) => {
          const localId = newLocalId();
          const previewUrl = URL.createObjectURL(file);
          previewUrlsRef.current.add(previewUrl);
          void upload(localId, file);
          return {
            localId,
            previewUrl,
            status: "uploading" as const,
            fileId: null,
            error: null,
          };
        });

        return [...current, ...added];
      });
    },
    [upload],
  );

  const remove = useCallback((localId: string) => {
    inFlightRef.current.get(localId)?.controller.abort();
    inFlightRef.current.delete(localId);

    setPhotos((current) => {
      const target = current.find((photo) => photo.localId === localId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return current.filter((photo) => photo.localId !== localId);
    });
  }, []);

  /** Vuelve todo a cero: para cuando el módulo reinicia tras un envío. */
  const reset = useCallback(() => {
    inFlightRef.current.forEach((entry) => entry.controller.abort());
    inFlightRef.current.clear();
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    setPhotos([]);
  }, []);

  const isUploading = photos.some((photo) => photo.status === "uploading");
  const fileIds = photos
    .filter((photo) => photo.status === "uploaded" && photo.fileId)
    .map((photo) => photo.fileId as string);

  return { photos, addFiles, remove, reset, isUploading, fileIds };
}
