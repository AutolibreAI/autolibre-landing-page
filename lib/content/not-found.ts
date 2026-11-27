import { BLOG_PUBLIC } from "@/lib/blog/visibility";
import type { IconName, NavLink } from "@/lib/content/types";
import { siteContent } from "@/lib/content/site";
import { PROVEEDORES_PATH } from "@/lib/proveedores/query";

/** Un destino de "Destinos sugeridos": un cartel con forma de flecha en el poste. */
export type NotFoundDestination = NavLink & {
  readonly id: string;
  /** Ícono chico del cartel (decorativo; clave de `components/ui/icon.tsx`). */
  readonly icon: IconName;
};

/**
 * Contenido del 404 global (`app/not-found.tsx`): cualquier URL que no existe
 * en el sitio.
 *
 * Tono de ruta: la patente dice "AB 404 NF", el titular es un cartel de calle
 * sin salida y el GPS recalcula hacia los destinos, que son carteles con
 * forma de flecha en un poste al costado del camino. El chiste va en el envoltorio; lo que pasó y qué hacer
 * se dice claro y en la primera lectura. Todo entra en la primera pantalla:
 * en un 404 nadie scrollea.
 *
 * Nada de esto se indexa (Next suma `noindex` a todo 404), así que no va al
 * sitemap ni a `llms.txt`.
 */
export const notFoundContent = {
  meta: { title: "Página no encontrada" },

  /**
   * Patente Mercosur arriba del `<h1>`. El texto de la patente es dibujo; el
   * SVG entero se anuncia con `plateLabel`.
   */
  plate: {
    country: "REPÚBLICA ARGENTINA",
    number: "AB 404 NF",
  },
  plateLabel: "Patente que dice AB 404 NF: error 404, página no encontrada",

  title: "Esta calle no tiene salida",
  body: "La página que buscás no existe o cambió de dirección. Puede que el link esté mal escrito o que sea viejo.",
  homeCta: { label: "Volver al inicio", href: "/" },

  /** `<h2>` de la lista de destinos (solo para lectores de pantalla). */
  destinationsTitle: "Destinos sugeridos",
  /** La voz del GPS: abre el camino de destinos. */
  gps: {
    lead: "Recalculando ruta…",
    text: "En 200 metros, doblá hacia donde sí hay algo.",
  },
  /**
   * En el orden del poste, de arriba abajo; las flechas alternan izquierda y
   * derecha. Etiquetas cortas a propósito: cada cartel mide 3/5 del ancho y en
   * 390px "Proveedores de la red" no entra en una línea junto al ícono.
   */
  destinations: [
    { id: "pedido", ...siteContent.nav.quoteLink, icon: "wrench" },
    { id: "proveedores", label: "Proveedores", href: PROVEEDORES_PATH, icon: "pin" },
    { id: "descarga", label: "Descargá la app", href: "/descarga", icon: "smartphone" },
    ...(BLOG_PUBLIC ? [{ id: "blog", label: "Blog", href: "/blog", icon: "document" as const }] : []),
    { id: "soporte", label: "Soporte", href: "/support", icon: "chat" },
  ] satisfies readonly NotFoundDestination[],
} as const;
