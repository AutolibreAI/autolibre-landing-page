import { productFacts } from "@/lib/content/product-facts";
import { PROVEEDORES_PLANES_PATH } from "@/lib/proveedores/query";

/**
 * Copy de `/terminos`.
 *
 * PENDIENTE DE REVISIÓN LEGAL (2026-11-27): este texto describe el servicio
 * actual (pedidos de propuestas, la app y los precios para proveedores) y
 * conserva las cláusulas que ya estaban publicadas; no suma cláusulas nuevas.
 * Falta que lo revise un abogado y sumar los datos de la sociedad (SAS en
 * formación: razón social, CUIT y domicilio) cuando existan. No inventar
 * cláusulas ni una entidad legal.
 *
 * Al cambiar el texto: actualizar `updatedAt` y la fecha de `/terminos` en
 * `app/sitemap.ts`.
 */
export const terminosContent = {
  title: "Términos y Condiciones",
  description:
    "Términos y condiciones de uso de AutoLibre y de este sitio: aceptación, limitación de responsabilidad, propiedad intelectual, modificaciones y ley aplicable.",
  breadcrumb: { home: "Inicio", current: "Términos y condiciones" },
  updatedAt: "noviembre 2026",

  acceptance: {
    title: "1. Aceptación",
    body: "Al usar este sitio, la app de AutoLibre o sus servicios, aceptás estos Términos y Condiciones en su totalidad.",
  },

  service: {
    title: "2. Descripción del servicio",
    paragraphs: [
      productFacts.definition,
      `Podés pedir propuestas ${productFacts.channels}. AutoLibre les pasa tu pedido a proveedores de tu zona y te manda sus propuestas por WhatsApp. Pedir propuestas es gratis y la elección del proveedor es tuya.`,
    ],
    /** Último párrafo, con link a la página de precios para proveedores. */
    providers: {
      before:
        "Los talleres y servicios del auto pueden registrarse en AutoLibre para recibir pedidos. Las condiciones para proveedores están en ",
      link: { label: "Precios para proveedores", href: PROVEEDORES_PLANES_PATH },
      after: ".",
    },
  },

  liability: {
    title: "3. Limitación de responsabilidad",
    body: "Los diagnósticos generados por AutoLibre son orientativos y no reemplazan la revisión de un mecánico profesional. AutoLibre no se responsabiliza por daños derivados de decisiones tomadas con base exclusiva en los resultados de la aplicación.",
  },

  ip: {
    title: "4. Propiedad intelectual",
    body: "Todo el contenido de este sitio (textos, imágenes, diseño y código) es propiedad de AutoLibre. Queda prohibida su reproducción sin autorización expresa.",
  },

  changes: {
    title: "5. Modificaciones",
    body: "Nos reservamos el derecho de modificar estos términos. Los cambios relevantes serán comunicados por email a los usuarios registrados.",
  },

  law: {
    title: "6. Ley aplicable",
    body: "Estos términos se rigen por las leyes de la República Argentina. Ante cualquier disputa, las partes se someten a la jurisdicción de los tribunales ordinarios de la Ciudad Autónoma de Buenos Aires.",
  },

  contact: {
    title: "7. Contacto",
    before: "Para consultas escribí a ",
  },
} as const;
