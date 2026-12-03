"use client";

import { useId, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import type { moduloPedidoContent } from "@/lib/content/modulo-pedido";
import { cn } from "@/lib/utils";
import { MAX_QUOTE_PHOTOS, type QuotePhoto } from "./use-quote-photos";

type FotosCopy = (typeof moduloPedidoContent)["taller"]["contact"]["fotos"];

/** Tipos que acepta el input: los mismos que el upload público del backend. */
const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";

/**
 * Fotos del problema, dentro del paso final (`RequestFlowOverlay`). Cada
 * foto sube sola apenas se elige (ver `useQuotePhotos`): acá solo se muestra
 * el estado — miniatura, "subiendo…" con el mismo ícono que `FieldStatusIcon`,
 * o el aviso de error — y el botón para sacarla.
 *
 * `role="group"` + `aria-labelledby`: no es un único control sino varios (el
 * de agregar y el de sacar cada foto), mismo patrón que los chips de "¿Y los
 * repuestos?" del propio overlay.
 */
export function PhotoUpload({
  copy,
  photos,
  onAddFiles,
  onRemove,
}: {
  readonly copy: FotosCopy;
  readonly photos: readonly QuotePhoto[];
  readonly onAddFiles: (files: readonly File[]) => void;
  readonly onRemove: (localId: string) => void;
}) {
  const labelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const canAddMore = photos.length < MAX_QUOTE_PHOTOS;

  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2.5">
      <p id={labelId} className="text-label font-semibold text-fg">
        {copy.label}
      </p>

      <ul className="flex flex-wrap gap-2.5">
        {photos.map((photo, index) => (
          <li key={photo.localId} className="flex w-20 flex-col items-center gap-1">
            <div
              className={cn(
                "relative size-20 overflow-hidden rounded-card border bg-card-muted",
                photo.status === "failed" ? "border-status-alert" : "border-control-line",
              )}
            >
              {/* Decorativa: el estado se anuncia con texto, no con el alt.
                  `next/image` no sirve acá: es un preview `blob:` efímero del
                  propio navegador, nunca contenido indexable. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.previewUrl} alt="" className="size-full object-cover" />
              {photo.status === "uploading" ? (
                <span className="absolute inset-0 flex items-center justify-center bg-fg/40 text-white">
                  <Icon
                    name="spinner"
                    size={22}
                    strokeWidth={2.4}
                    className="animate-spin motion-reduce:hidden"
                  />
                  <Icon
                    name="ellipsis"
                    size={22}
                    strokeWidth={2.4}
                    className="hidden motion-reduce:block"
                  />
                  <span className="sr-only">{copy.uploadingLabel}</span>
                </span>
              ) : null}
              {photo.status === "failed" ? (
                <span className="absolute inset-0 flex items-center justify-center bg-status-alert/10 text-status-alert">
                  <Icon name="alert" size={22} strokeWidth={2} />
                </span>
              ) : null}
            </div>
            {photo.status === "failed" ? (
              <p className="text-center text-[0.6875rem] leading-tight text-status-alert">
                {copy.errorLabel}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => onRemove(photo.localId)}
              aria-label={`${copy.removeLabel} ${index + 1}`}
              className="flex min-h-11 w-20 items-center justify-center rounded-card text-fg-muted transition-colors hover:text-status-alert motion-reduce:transition-none"
            >
              <Icon name="x" size={18} strokeWidth={2} />
            </button>
          </li>
        ))}

        {canAddMore ? (
          <li>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex size-20 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-control-line-strong text-fg-muted transition-colors hover:border-action hover:text-fg motion-reduce:transition-none"
            >
              <Icon name="camera" size={22} strokeWidth={1.8} />
              <span className="text-[0.6875rem] leading-tight">{copy.addLabel}</span>
            </button>
          </li>
        ) : null}
      </ul>

      {/* El motivo de cada falla, numerado igual que "Quitar foto N": en la
          miniatura (80px) no entra. Siempre montado para que `aria-live`
          anuncie los errores nuevos. */}
      <ul aria-live="polite" className="flex flex-col gap-1 empty:hidden">
        {photos.map((photo, index) =>
          photo.status === "failed" && photo.error ? (
            <li key={photo.localId} className="text-label text-status-alert">
              {`${copy.errors.photoPrefix} ${index + 1}: ${photo.error}`}
            </li>
          ) : null,
        )}
      </ul>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          // Copia a un array ANTES de limpiar el input: el `FileList` es una
          // referencia viva y `value = ""` lo vacía.
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onAddFiles(files);
          // Permite re-elegir el mismo archivo (si se sacó y se quiere volver
          // a sumar): sin esto, `onChange` no dispara dos veces con el mismo valor.
          event.target.value = "";
        }}
      />

      <p className="text-label text-fg-muted">{copy.optionalHint}</p>
    </div>
  );
}
