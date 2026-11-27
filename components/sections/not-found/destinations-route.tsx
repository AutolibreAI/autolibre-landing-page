import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { ANALYTICS_EVENTS, QUOTE_CTA_PLACEMENTS } from "@/lib/analytics/events";
import type { NotFoundDestination } from "@/lib/content/not-found";
import { cn } from "@/lib/utils";

type DestinationsRouteProps = {
  readonly titleId: string;
  /** `<h2>` de la lista (solo lectores de pantalla). */
  readonly title: string;
  readonly gps: { readonly lead: string; readonly text: string };
  readonly destinations: readonly NotFoundDestination[];
  readonly className?: string;
};

/** Props compartidas de las dos capas de la ruta punteada del camino. */
const routeLine = {
  x1: 0,
  y1: 50,
  x2: 100,
  y2: 50,
  strokeWidth: 4,
  strokeLinecap: "round",
  strokeDasharray: "0.1 11",
  vectorEffect: "non-scaling-stroke",
} as const;

/**
 * Fondo de un cartel con forma de flecha, dibujado apuntando a la DERECHA (el
 * de la izquierda es el mismo, espejado con `-scale-x-100`). Se estira al
 * tamaño del link (`preserveAspectRatio="none"`); los trazos no se deforman
 * (`non-scaling-stroke`).
 * - Placa: `brand-hover` (blanco encima 5.74:1), `action` en hover (14.88:1).
 *   El trazo del mismo color con `linejoin` redondo le redondea las puntas.
 * - Filete blanco interno, como los carteles viales.
 */
function ArrowPlate() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 48"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible drop-shadow-sm transition-[filter] group-hover:drop-shadow-md motion-reduce:transition-none"
    >
      <polygon
        points="0,0 88,0 100,24 88,48 0,48"
        strokeWidth="4"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="fill-brand-hover stroke-brand-hover transition-colors group-hover:fill-action group-hover:stroke-action motion-reduce:transition-none"
      />
      <polygon
        points="2.5,4.5 86.5,4.5 96,24 86.5,43.5 2.5,43.5"
        fill="none"
        strokeWidth="2"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="stroke-white"
      />
    </svg>
  );
}

/**
 * "Destinos sugeridos" del 404: un poste indicador al costado del camino, con
 * un cartel en forma de flecha por destino (verde vial con filete blanco).
 * Las flechas alternan: las de la izquierda apuntan a la izquierda y las de la
 * derecha, a la derecha. El último cartel apunta a la izquierda (con 5
 * destinos) y así en celular no queda debajo del botón flotante de WhatsApp,
 * que vive abajo a la derecha.
 *
 * Los carteles SON los links: HTML real (`Link`) en una `<ul>` dentro de un
 * `<nav>`, sobre el dibujo (poste, camino y ruta son `aria-hidden`). Toda la
 * placa es clickeable. Affordance de botón además de cartel: ícono del
 * destino, chevron hacia la punta, hover que levanta e inclina la placa sobre
 * el poste y la oscurece, `active` que la aprieta y foco con anillo grueso.
 *
 * Server Component, sin JS. Movimiento solo con `motion-safe:` (ver el bloque
 * 404 al final de `globals.css`).
 */
export function DestinationsRoute({
  titleId,
  title,
  gps,
  destinations,
  className,
}: DestinationsRouteProps) {
  return (
    <nav aria-labelledby={titleId} className={cn("flex flex-col", className)}>
      <h2 id={titleId} className="sr-only">
        {title}
      </h2>

      {/* La voz del GPS. */}
      <p className="mx-auto flex max-w-full items-center gap-3 rounded-card border border-card-line bg-card px-4 py-2 shadow-popover md:py-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-hover">
          <Icon name="navigation" size={16} strokeWidth={2} />
        </span>
        <span className="text-sm leading-snug text-pretty text-fg-muted">
          <strong className="block font-display text-base font-semibold text-fg">{gps.lead}</strong>
          {gps.text}
        </span>
      </p>

      <div className="relative mt-2 md:mt-3">
        {/* Poste: de arriba de todo hasta la vereda del camino, con tapa y anclaje. */}
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-4 left-1/2 w-2 -translate-x-1/2 rounded-t-full bg-ghost lg:bottom-5"
        />
        <span
          aria-hidden="true"
          className="absolute bottom-3.5 left-1/2 h-2 w-8 -translate-x-1/2 rounded-full bg-fg-subtle lg:bottom-4.5"
        />

        <ul className="relative flex flex-col gap-1.5 pt-3 pb-5 lg:gap-3 lg:pt-4 lg:pb-8">
          {destinations.map((destination, index) => {
            const pointsLeft = index % 2 === 0;
            return (
              <li key={destination.id} className={cn("flex", pointsLeft ? "justify-start" : "justify-end")}>
                <Link
                  href={destination.href}
                  className={cn(
                    // La placa ocupa 2/3 (3/5 desde `lg`) y cruza el poste, que está en el 50%.
                    "group relative flex h-11 w-2/3 items-center gap-2 text-white transition-[translate,rotate,scale] duration-200 ease-out active:scale-98 motion-safe:animate-sign-plant motion-reduce:transition-none focus-visible:outline-3 focus-visible:outline-offset-4 lg:h-12 lg:w-3/5",
                    // Gira sobre el poste: el borde pegado a él es el eje.
                    pointsLeft
                      ? "origin-right flex-row-reverse pr-4 pl-7 motion-safe:hover:-translate-y-0.5 motion-safe:hover:rotate-2 lg:pl-8"
                      : "origin-left pr-7 pl-4 motion-safe:hover:-translate-y-0.5 motion-safe:hover:-rotate-2 lg:pr-8",
                  )}
                  // Escalonado: arranca cuando la ruta ya va pasando.
                  style={{ animationDelay: `${300 + index * 120}ms` }}
                  {...(destination.id === "pedido"
                    ? {
                        "data-analytics-event": ANALYTICS_EVENTS.quoteCtaClicked,
                        "data-analytics-quote-placement": QUOTE_CTA_PLACEMENTS.notFound,
                      }
                    : {})}
                >
                  <span className={cn("absolute inset-0", pointsLeft && "-scale-x-100")}>
                    <ArrowPlate />
                  </span>
                  {/* Ícono + nombre, siempre en orden de lectura y centrados
                      entre la cola (pegada al poste) y el chevron de la punta. */}
                  <span className="relative flex min-w-0 flex-1 items-center justify-center gap-2">
                    <Icon name={destination.icon} size={18} strokeWidth={2} className="shrink-0" />
                    <span className="truncate font-display text-control leading-tight font-semibold lg:text-base">
                      {destination.label}
                    </span>
                  </span>
                  <Icon
                    name={pointsLeft ? "chevron-left" : "chevron-right"}
                    size={18}
                    strokeWidth={2.5}
                    className="relative shrink-0"
                  />
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Camino con la ruta del GPS: una capa suave siempre visible y la
            fuerte que se revela encima. */}
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-4 rounded-full bg-brand-50 lg:h-5">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
            <line {...routeLine} className="stroke-brand-200" />
          </svg>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full motion-safe:animate-route-reveal"
          >
            <line {...routeLine} className="stroke-brand" />
          </svg>
        </div>
      </div>
    </nav>
  );
}
