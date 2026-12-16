import { productFacts } from "@/lib/content/product-facts";

/**
 * Configuración SEO global. Todo lo que se repite entre páginas
 * (URL canónica base, nombre del sitio, OG por defecto) vive acá.
 */

export const siteConfig = {
  name: "AutoLibre",
  legalName: "AutoLibre.AI",
  /**
   * URL absoluta del sitio. Se usa como `metadataBase`, así todas las
   * rutas relativas de canonical/OG se resuelven a absolutas solas.
   */
  url: "https://autolibre.ai",
  locale: "es_AR",
  lang: "es-AR",
  title: "AutoLibre · Todo para tu auto, en un solo lugar",
  /**
   * Meta description por defecto y del manifest. Sale de `productFacts`
   * (versión corta de la definición canónica); el structured data usa la
   * definición completa (`lib/seo/schema.ts`).
   */
  description: productFacts.metaDescription,
  keywords: [
    "app para autos",
    "historial de vehículo",
    "diagnóstico OBD2 con IA",
    "vencimientos VTV seguro patente",
    "talleres mecánicos AMBA",
    "presupuesto taller online",
    "mantenimiento preventivo auto",
  ],
  ogImage: {
    url: "/brand/og-image.png?v=2026-12-02",
    width: 1200,
    height: 630,
    alt: "AutoLibre — Todo para tu auto, en un solo lugar",
  },
  /**
   * Logo para el `Organization` de schema.org — el que Google usa en el
   * knowledge panel. Tiene que ser cuadrado y de 112x112 como mínimo, así que
   * es el isotipo recentrado, no el lockup (que es apaisado y se recortaría).
   */
  logo: {
    url: "/brand/logo-square.png",
    width: 512,
    height: 512,
  },
  /**
   * Fichas de la app en las tiendas. Son la conversión de la landing desde
   * el lanzamiento: cualquier CTA de descarga sale de acá, no hardcodeado.
   */
  stores: {
    // Atribución de App Store pendiente: necesita `pt` (provider token de App
    // Store Connect, todavía no lo tenemos) + `ct` (campaign token). Sin `pt`,
    // `ct` no se registra: no se agrega ninguno de los dos hasta tenerlo.
    appStore: "https://apps.apple.com/ar/app/autolibreai/id6777068403",
    /**
     * Link de los CTA de descarga: lleva el install referrer de Google Play
     * (`referrer` = `utm_source=autolibre_web&utm_medium=web`, URL-encoded),
     * así las instalaciones que vienen del sitio se atribuyen en Play Console.
     * Para identificar la ficha (schema.org `sameAs`, `llms.txt`) usar
     * `playStoreListing`, sin parámetros de campaña.
     */
    playStore:
      "https://play.google.com/store/apps/details?id=com.autolibreai&referrer=utm_source%3Dautolibre_web%26utm_medium%3Dweb",
    /** URL canónica de la ficha de Google Play, sin atribución. */
    playStoreListing:
      "https://play.google.com/store/apps/details?id=com.autolibreai",
    /** Bundle/package id — lo pide el schema y los deep links. */
    appStoreId: "6777068403",
    androidPackage: "com.autolibreai",
  },
  contact: {
    email: "contact@autolibre.ai",
    /**
     * Línea de SOPORTE: ayuda, proveedores, planes y pagos. La atiende una
     * persona. Los pedidos de conductores van a `ordersPhoneE164`.
     * Formato legible, para mostrar en pantalla.
     */
    phone: "+54 9 11 7280-4347",
    /** E.164 — es el formato que pide schema.org y el que entiende `tel:`. */
    phoneE164: "+5491172804347",
    /** wa.me sólo acepta dígitos: sin +, sin espacios y sin guiones. */
    whatsapp:
      "https://wa.me/5491172804347?text=Hola!%20Me%20interesa%20comprar%20un%20escáner!",
    /** El mismo chat sin mensaje precargado: pie de página y preguntas frecuentes. */
    whatsappChat: "https://wa.me/5491172804347",
    /**
     * Línea del BOT de clientes: hacer o consultar un pedido (AUT-206). Es otro
     * número que el de soporte y no va en el schema ni en `llms.txt`.
     */
    ordersPhoneE164: "+5491176320833",
    /** El chat del bot sin mensaje precargado: lo usa el botón flotante. */
    ordersWhatsappChat: "https://wa.me/5491176320833",
  },
  social: [
    "https://www.tiktok.com/@autolibreai",
    "https://www.instagram.com/autolibreai/",
    "https://x.com/autolibreai",
    "https://www.linkedin.com/company/autolibre-ai",
  ],
  /**
   * Handle de X para `twitter:site` y `twitter:creator`. Sin esto la tarjeta
   * se publica sin atribuir la cuenta. Va acá y no derivado de `social[2]`
   * porque parsear el handle desde la URL se rompe el día que cambie el
   * orden del array.
   */
  xHandle: "@autolibreai",
} as const;

export type SiteConfig = typeof siteConfig;
