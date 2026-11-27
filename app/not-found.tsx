import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { DestinationsRoute } from "@/components/sections/not-found/destinations-route";
import { LicensePlate } from "@/components/sections/not-found/license-plate";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/section";
import { notFoundContent } from "@/lib/content/not-found";

const TITLE_ID = "pagina-no-encontrada";
const DESTINATIONS_ID = "destinos-sugeridos";

/**
 * Sin canonical ni Open Graph a propósito (no es una página del sitio), por
 * eso no pasa por `createMetadata`: solo el título y el `noindex`. Next ya
 * suma `noindex` a toda respuesta 404; va explícito por si algún día este
 * archivo se renderiza con otro status. Fuera del sitemap y de `llms.txt`.
 */
export const metadata: Metadata = {
  title: notFoundContent.meta.title,
  robots: { index: false, follow: true },
};

/**
 * 404 global: cualquier URL que no existe en el sitio (y los `notFound()` de
 * segmentos sin `not-found.tsx` propio). Server Component, sin islas.
 *
 * Una sola pantalla, sin scroll (en un 404 nadie scrollea): la sección mide
 * el alto de la pantalla menos el header (`min-h-below-header`) y el
 * contenido entra adentro, centrado. El footer queda abajo del pliegue.
 * - Izquierda: la patente Mercosur "AB 404 NF" arriba del `<h1>`, la bajada
 *   y "Volver al inicio".
 * - Derecha (abajo en celular): el camino del GPS con un cartel de ruta por
 *   destino; los carteles son los links.
 *
 * Sin evento propio de analytics: el `$pageview` de PostHog ya registra la URL
 * rota y el título "Página no encontrada", y un evento al montar pediría una
 * isla client solo para eso. El cartel "Hacé tu pedido" cuenta como
 * `quote_cta_clicked` con `placement: "not_found"`.
 *
 * Outline: h1 (mensaje) → h2 "Destinos sugeridos" (`sr-only`).
 */
export default function NotFound() {
  const { plate, plateLabel, title, body, homeCta, destinationsTitle, gps, destinations } =
    notFoundContent;

  return (
    <PageShell>
      <Section
        tone="card"
        aria-labelledby={TITLE_ID}
        className="flex min-h-below-header items-center border-t-0 py-6 md:py-10"
        containerClassName="grid items-center gap-5 lg:grid-cols-2 lg:gap-16"
      >
        <div>
          <LicensePlate
            country={plate.country}
            number={plate.number}
            label={plateLabel}
            className="-ml-2 w-44 sm:w-56 lg:w-64"
          />
          <h1
            id={TITLE_ID}
            className="mt-3 font-display text-display-xs font-bold tracking-tight text-balance text-fg xs:text-display-sm md:mt-5 md:text-display-md lg:text-display-lg"
          >
            {title}
          </h1>
          <p className="mt-3 max-w-140 text-lead text-pretty text-fg-muted md:mt-4 md:text-lead-lg">
            {body}
          </p>
          <ButtonLink
            href={homeCta.href}
            variant="primary"
            size="52"
            className="mt-5 max-sm:w-full md:mt-8"
          >
            <Icon name="arrow-left" size={20} strokeWidth={2} />
            {homeCta.label}
          </ButtonLink>
        </div>

        <DestinationsRoute
          titleId={DESTINATIONS_ID}
          title={destinationsTitle}
          gps={gps}
          destinations={destinations}
          className="w-full lg:max-w-md lg:justify-self-end"
        />
      </Section>
    </PageShell>
  );
}
