import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { RoutePlateIllustration } from "@/components/sections/not-found/route-plate-illustration";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/section";
import { ANALYTICS_EVENTS, QUOTE_CTA_PLACEMENTS } from "@/lib/analytics/events";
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
 * Concepto de ruta: una patente Mercosur que dice "AB 404 NF", una ruta de
 * GPS que termina en un cartel de calle sin salida y, abajo, los "Destinos
 * sugeridos" como carteles verdes de ruta (los de las autopistas argentinas,
 * con filete blanco). El chiste es el envoltorio; el `<h1>` y la bajada dicen
 * sin vueltas qué pasó.
 *
 * Sin evento propio de analytics: el `$pageview` de PostHog ya registra la URL
 * rota y el título "Página no encontrada", y un evento al montar pediría una
 * isla client solo para eso. El "Hacé tu pedido" de los destinos sí cuenta
 * como `quote_cta_clicked` con `placement: "not_found"`.
 *
 * Outline: h1 (mensaje) → h2 "Destinos sugeridos".
 */
export default function NotFound() {
  const { plate, plateLabel, title, body, homeCta, gps, destinationsTitle, destinations } =
    notFoundContent;

  return (
    <PageShell>
      <Section
        tone="card"
        spacing="md"
        aria-labelledby={TITLE_ID}
        className="border-t-0"
        containerClassName="grid items-center gap-6 lg:grid-cols-2 lg:gap-16"
      >
        {/* En celular el dibujo va arriba (la patente es lo que se recuerda);
            desde `lg`, a la derecha del texto. Es una imagen: el orden visual
            no cambia el orden de lectura. */}
        <RoutePlateIllustration
          country={plate.country}
          number={plate.number}
          label={plateLabel}
          className="mx-auto max-w-md lg:order-last lg:max-w-none"
        />

        <div>
          <h1
            id={TITLE_ID}
            className="font-display text-display-xs font-bold tracking-tight text-balance text-fg xs:text-display-sm md:text-display-md lg:text-display-lg"
          >
            {title}
          </h1>
          <p className="mt-4 max-w-140 text-lead text-pretty text-fg-muted md:text-lead-lg">{body}</p>
          <ButtonLink href={homeCta.href} variant="primary" size="52" className="mt-8 max-sm:w-full">
            <Icon name="arrow-left" size={20} strokeWidth={2} />
            {homeCta.label}
          </ButtonLink>
        </div>
      </Section>

      <Section tone="canvas" spacing="md" aria-labelledby={DESTINATIONS_ID}>
        <h2
          id={DESTINATIONS_ID}
          className="font-display text-3xl leading-tight font-bold text-fg md:text-4xl"
        >
          {destinationsTitle}
        </h2>

        {/* La voz del GPS: una línea, con el ícono de navegación. */}
        <p className="mt-4 flex items-start gap-3 text-lead text-fg-muted md:text-lead-lg">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-hover">
            <Icon name="navigation" size={16} strokeWidth={2} />
          </span>
          <span>
            <strong className="font-semibold text-fg">{gps.lead}</strong> {gps.text}
          </span>
        </p>

        <ul className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {destinations.map((destination) => (
            <li key={destination.id} className="sm:first:col-span-2 xl:first:col-span-1">
              <Link
                href={destination.href}
                className="group relative flex h-full min-h-32 flex-col justify-between gap-6 rounded-card bg-brand-hover p-6 text-white transition-colors hover:bg-action motion-reduce:transition-none"
                {...(destination.id === "pedido"
                  ? {
                      "data-analytics-event": ANALYTICS_EVENTS.quoteCtaClicked,
                      "data-analytics-quote-placement": QUOTE_CTA_PLACEMENTS.notFound,
                    }
                  : {})}
              >
                {/* Filete blanco de los carteles de ruta. */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1.5 rounded-xl border-2 border-white"
                />
                <span className="flex items-start justify-between gap-3">
                  <span className="font-display text-xl leading-tight font-semibold">
                    {destination.label}
                  </span>
                  <Icon
                    name="arrow-right"
                    size={24}
                    strokeWidth={2}
                    className="shrink-0 transition-transform motion-safe:group-hover:translate-x-1 motion-reduce:transition-none"
                  />
                </span>
                <span className="text-sm leading-snug text-pretty">{destination.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </PageShell>
  );
}
