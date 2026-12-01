"use client";

import { useEffect } from "react";
import { captureOnEntry } from "@/lib/attribution";

/**
 * Isla hoja sin UI: guarda los parámetros de campaña de la URL de entrada
 * (`utm_*`, `gclid`, `fbclid`, referrer externo y landing) en
 * `localStorage` para mandarlos con el pedido. Reglas en `lib/attribution.ts`.
 *
 * Una sola vez, en un efecto después de hidratar: el layout no se desmonta al
 * navegar, así que solo cuenta la página de entrada (no las navegaciones
 * internas). Lee `window.location` y NO `useSearchParams`, que obligaría a un
 * `<Suspense>` y haría bailout a CSR. Va siempre montada (no depende de que
 * haya Pixel, GTM o PostHog): la atribución viaja al backend con el pedido.
 */
export function AttributionCapture() {
  useEffect(() => {
    captureOnEntry();
  }, []);
  return null;
}
