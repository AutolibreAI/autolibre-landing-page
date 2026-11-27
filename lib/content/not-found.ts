import { BLOG_PUBLIC } from "@/lib/blog/visibility";
import { siteContent } from "@/lib/content/site";
import { PROVEEDORES_PATH } from "@/lib/proveedores/query";

/** Un destino de "Destinos sugeridos": un cartel de ruta con su bajada. */
export type NotFoundDestination = {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly description: string;
};

/**
 * Contenido del 404 global (`app/not-found.tsx`): cualquier URL que no existe
 * en el sitio.
 *
 * Tono de ruta: la patente dice "AB 404 NF", el titular es un cartel de calle
 * sin salida y el GPS recalcula hacia los destinos. El chiste va en el
 * envoltorio; lo que pasó y qué hacer se dice claro y en la primera lectura.
 *
 * Nada de esto se indexa (Next suma `noindex` a todo 404), así que no va al
 * sitemap ni a `llms.txt`. Las bajadas de los destinos repiten textos que ya
 * están en el sitio (directorio, descarga): nada nuevo que verificar contra
 * `PRODUCT.md`.
 */
export const notFoundContent = {
  meta: { title: "Página no encontrada" },

  /**
   * Patente Mercosur del gráfico. El texto de la patente es dibujo
   * (`aria-hidden` dentro del SVG); el SVG entero se anuncia con `plateLabel`.
   */
  plate: {
    country: "REPÚBLICA ARGENTINA",
    number: "AB 404 NF",
  },
  plateLabel: "Patente que dice AB 404 NF: error 404, página no encontrada",

  title: "Esta calle no tiene salida",
  body: "La página que buscás no existe o cambió de dirección. Puede que el link esté mal escrito o que sea viejo.",
  homeCta: { label: "Volver al inicio", href: "/" },

  /** La voz del GPS: abre la lista de destinos. */
  gps: {
    lead: "Recalculando ruta…",
    text: "En 200 metros, doblá hacia donde sí hay algo.",
  },
  destinationsTitle: "Destinos sugeridos",
  destinations: [
    {
      id: "pedido",
      ...siteContent.nav.quoteLink,
      description: "Contanos qué le pasa a tu auto y te responden proveedores de tu zona.",
    },
    {
      id: "proveedores",
      label: "Proveedores de la red",
      href: PROVEEDORES_PATH,
      description: "Talleres, aseguradoras, estudios para multas y casas de repuestos.",
    },
    {
      id: "descarga",
      label: "Descargá la app",
      href: "/descarga",
      description: "Gratis, para iPhone y Android.",
    },
    ...(BLOG_PUBLIC
      ? [
          {
            id: "blog",
            label: "Blog",
            href: "/blog",
            description: "Guías que responden preguntas concretas sobre tu auto.",
          },
        ]
      : []),
    {
      id: "soporte",
      label: "Soporte",
      href: "/support",
      description: "¿Algo no anda? Escribinos y te respondemos lo antes posible.",
    },
  ] satisfies readonly NotFoundDestination[],
} as const;
