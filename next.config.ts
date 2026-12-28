import type { NextConfig } from "next";
import { blogFilterRewrites } from "./lib/blog/filter-rewrites";

/**
 * Host de ingesta de PostHog (región US). Sólo server: lo usan estos rewrites
 * y `posthog-node` (`lib/analytics/posthog-server.ts`). El navegador nunca lo
 * ve: habla con `/ingest`, en el mismo origen.
 */
const POSTHOG_HOST = (process.env.POSTHOG_HOST?.trim() || "https://us.i.posthog.com").replace(
  /\/+$/,
  "",
);
/** Los assets (`array.js`, extensiones) salen de otro host que la ingesta. */
const POSTHOG_ASSETS_HOST = "https://us-assets.i.posthog.com";

/**
 * Host donde el backend aloja las imágenes de los perfiles de proveedor
 * (portada, logo, trabajos). Solo se declara si la variable existe: sin ella
 * esas imágenes se renderizan `unoptimized` en vez de romper la página
 * (ver `isUnoptimizedImage` en `lib/provider-profile/present.ts`).
 */
const PROVIDER_IMAGE_HOST = process.env.PROVIDER_IMAGE_HOST?.trim();

const nextConfig: NextConfig = {
  images: {
    /**
     * 75 es el default de Next. 90 lo usan los banners de imagen de los
     * aliados (`ImageAllySlide` en `components/sections/home/allies.tsx`):
     * traen texto chico dentro de la pieza y a 75 perdía nitidez. Desde Next
     * 16 toda calidad que se use tiene que estar en esta lista.
     */
    qualities: [75, 90],
    /**
     * 31 días (el default son 4 horas): cada vez que vence la caché, Vercel
     * vuelve a transformar la imagen y gasta cupo del plan. Si se reemplaza
     * una imagen con el mismo nombre, la vieja puede seguir saliendo hasta
     * 31 días: conviene cambiarle el nombre al archivo.
     */
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "hebbkx1anhila5yf.public.blob.vercel-storage.com",
      },
      // Assets de Hygraph (portadas e imágenes del blog): media.graphassets.com
      // y los hosts por región, ej. us-west-2.graphassets.com.
      {
        protocol: "https",
        hostname: "**.graphassets.com",
      },
      ...(PROVIDER_IMAGE_HOST
        ? [{ protocol: "https" as const, hostname: PROVIDER_IMAGE_HOST }]
        : []),
    ],
  },
  /**
   * Rutas viejas de la sección de proveedores. Las dos primeras estaban indexadas en producción:
   * `/proveedor` era el directorio y `/proveedor/<slug>` el perfil de cada
   * negocio. Sin estos redirects se pierde el posicionamiento y se rompen los
   * links que los negocios compartieron de su perfil.
   *
   * `statusCode: 301` y no `permanent: true`: este último emite 308. La query
   * (`?rubro=`, `?pagina=`) pasa sola al destino. `/proveedores` NO está
   * acá: sigue existiendo, ahora con el directorio.
   */
  /**
   * Cabeceras de seguridad en todas las respuestas (auditoría SEO del
   * 2026-12-01). `SAMEORIGIN` y no `DENY`: el sitio no se embebe afuera, pero
   * no rompe un iframe propio. HSTS ya lo pone Vercel; no se toca sin decisión.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      /** Primera ruta de la página del adaptador: se acortó el 2026-12-28. */
      {
        source: "/adaptador-obd2",
        destination: "/obd2",
        statusCode: 301,
      },
      {
        source: "/proveedor",
        destination: "/proveedores",
        statusCode: 301,
      },
      {
        source: "/proveedor/:slug",
        destination: "/proveedores/:slug",
        statusCode: 301,
      },
      /**
       * El formulario del alta vivía en `/proveedores/registro/formulario`
       * hasta el 2026-11-05; hoy `/proveedores/registro` ES el formulario. La
       * query pasa sola: el `?next=` de la contratación (`withReturnHref`)
       * llega intacto a la isla del formulario.
       */
      {
        source: "/proveedores/registro/formulario",
        destination: "/proveedores/registro",
        statusCode: 301,
      },
      /**
       * Contratación de planes de suscripción cerrada (decisión del dueño,
       * 2026-11-27): ya no se venden planes y todas las suscripciones viejas
       * están canceladas. Quien llegue con un link viejo (`?plan=plus`) ve los
       * precios y packs vigentes. TEMPORAL (307) a propósito: la lógica del
       * checkout, `/proveedores/contratar/resultado` y el backend quedan por si
       * se reactiva; volver atrás es borrar esta regla. Corre antes que
       * `proxy.ts`, así que no pide login. Solo la ruta exacta: no toca
       * `/resultado`.
       */
      {
        source: "/proveedores/contratar",
        destination: "/proveedores/planes",
        permanent: false,
      },
      /**
       * Barra final: `/descarga/` → `/descarga` (308). Next lo hacía solo,
       * pero `skipTrailingSlashRedirect` (abajo, para PostHog) lo apaga y
       * cada página respondía 200 en dos URLs. Excluye `/ingest` y todo lo
       * que cuelga de ahí (PostHog llama a `/ingest/e/`, `/ingest/flags/`).
       * `.+` exige al menos un carácter: la raíz `/` no matchea. La query
       * pasa sola al destino.
       */
      {
        source: "/:path((?!ingest/|ingest$).+)/",
        destination: "/:path",
        permanent: true,
      },
    ];
  },
  /**
   * Reverse proxy de PostHog: `/ingest/*` del mismo origen en lugar de
   * `*.posthog.com`, que muchos bloqueadores filtran. Orden importa: los de
   * assets van antes que el comodín de ingesta. `/ingest` no es una página:
   * no está en el sitemap y `robots.ts` la excluye.
   */
  async rewrites() {
    return {
      /**
       * `/proveedores` con filtros o paginado → `app/proveedores-filtros`
       * (la URL visible no cambia). La página base es estática (ISR) y leer
       * `searchParams` la volvería dinámica: las variantes van a una ruta
       * aparte que sí los lee. `beforeFiles` porque `/proveedores` existe
       * como página y los rewrites comunes se miran después del filesystem.
       * Un rewrite por parámetro: dentro de un `has`, las condiciones son Y.
       * La query pasa sola al destino.
       *
       * `/blog` y `/blog/[category]` usan el mismo recurso, hacia
       * `app/blog-filtros` (reglas en `lib/blog/filter-rewrites.ts`).
       */
      beforeFiles: [
        ...["rubro", "zona", "q", "pagina"].map((key) => ({
          source: "/proveedores",
          has: [{ type: "query" as const, key }],
          destination: "/proveedores-filtros",
        })),
        ...blogFilterRewrites(),
      ],
      afterFiles: [
        {
          source: "/ingest/static/:path*",
          destination: `${POSTHOG_ASSETS_HOST}/static/:path*`,
        },
        {
          source: "/ingest/array/:path*",
          destination: `${POSTHOG_ASSETS_HOST}/array/:path*`,
        },
        {
          source: "/ingest/:path*",
          destination: `${POSTHOG_HOST}/:path*`,
        },
      ],
      fallback: [],
    };
  },
  // PostHog llama a endpoints con barra final (`/e/`, `/flags/`): sin esto,
  // Next los redirige (308) y se pierden los eventos.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
