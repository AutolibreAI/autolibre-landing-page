import { getImageProps } from "next/image";
import { ALLIES, ALLY_PLACEMENTS, ANALYTICS_EVENTS, type AllyPlacement } from "@/lib/analytics/events";
import { sealsContent } from "@/lib/content/seals";
import { siteContent } from "@/lib/content/site";
import { autodiagnosticoUrl, type AutodiagnosticoPlacement } from "@/lib/proveedores/seals";
import { cn } from "@/lib/utils";

const { offer } = sealsContent;

/** `placement` del banner (UTM) ⇒ `placement` de `ally_clicked`. */
const ANALYTICS_PLACEMENT: Record<AutodiagnosticoPlacement, AllyPlacement> = {
  cuenta: ALLY_PLACEMENTS.cuenta,
  "registro-exito": ALLY_PLACEMENTS.registroExito,
  registro: ALLY_PLACEMENTS.registro,
};

/**
 * Calidad 90 y no la de 75 por defecto: el texto de la pieza pierde nitidez
 * a 75 (mismo criterio que los banners de imagen del Home; habilitada en
 * `images.qualities` de `next.config.ts`).
 */
const QUALITY = 90;

type AutodiagnosticoBannerProps = {
  /** Dónde está: va como `utm_content` y como `placement` de `ally_clicked`. */
  readonly placement: AutodiagnosticoPlacement;
  /**
   * `true`: toda la pieza es el link a la tienda (otra pestaña, `sponsored`).
   * `false`: imagen sola, sin salida (la landing del alta no pierde registros
   * por un click afuera).
   */
  readonly linked: boolean;
  /**
   * `responsive`: pieza 16:9 en celular y la ancha (2000×420) desde `md`, a lo
   * ancho del `Container` wide. `compact`: siempre la 16:9, para columnas
   * angostas (la pantalla de estado del alta, de 640px como máximo), donde la
   * ancha quedaría de 130px de alto.
   */
  readonly layout?: "responsive" | "compact";
  readonly className?: string;
};

/**
 * Banner de Autodiagnóstico (5% en su tienda para los proveedores de la red),
 * solo para proveedores: Resumen de "Mi negocio", pantalla de estado del alta
 * y la landing "Sumá tu negocio". Nunca en páginas para conductores.
 *
 * Sin `"use client"` ni nada del server: se renderiza igual adentro de las
 * islas (`/cuenta`, el alta) que en la landing (Server Component). El click
 * lo mide el listener delegado de `data-analytics-event` (`AnalyticsEvents`,
 * en el layout): cero JS propio.
 *
 * Dirección de arte con `<picture>` + `getImageProps` (una pieza por pantalla,
 * cada una optimizada por Next al ancho que se muestra). La caja toma la
 * proporción de la pieza que corresponde (`aspect-video` / `md:aspect-100/21`,
 * más el `width`/`height` del `<source>`), así que no hay CLS. Lazy (default
 * de `getImageProps`): nunca es la LCP.
 */
export function AutodiagnosticoBanner({ placement, linked, layout = "responsive", className }: AutodiagnosticoBannerProps) {
  const alt = linked ? `${offer.alt} ${offer.cta} ${siteContent.nav.externalHint}` : offer.alt;
  const compact = layout === "compact";

  // Celular (y `compact`, siempre): el ancho del `Container` wide (88vw), o
  // 640px en la pantalla de estado del alta.
  const {
    props: { srcSet: mobileSrcSet, sizes: mobileSizes, ...img },
  } = getImageProps({
    ...offer.mobile,
    alt,
    quality: QUALITY,
    sizes: compact ? "(min-width: 768px) 640px, 88vw" : "88vw",
  });
  // Desde `md`: el `Container` wide (88vw, tope 1440px).
  const {
    props: { srcSet: desktopSrcSet, sizes: desktopSizes },
  } = getImageProps({ ...offer.desktop, alt, quality: QUALITY, sizes: "min(88vw, 1440px)" });

  const image = (
    <picture>
      {compact ? null : (
        <source
          media="(min-width: 768px)"
          srcSet={desktopSrcSet}
          sizes={desktopSizes}
          width={offer.desktop.width}
          height={offer.desktop.height}
        />
      )}
      {/* `<img>` de `getImageProps` (optimizada por Next) dentro de `<picture>`. */}
      <img
        {...img}
        srcSet={mobileSrcSet}
        sizes={mobileSizes}
        alt={alt}
        className={cn("block h-auto w-full aspect-video", !compact && "md:aspect-100/21")}
      />
    </picture>
  );

  const frame = "block overflow-hidden rounded-card border border-card-line bg-card";

  if (!linked) return <div className={cn(frame, className)}>{image}</div>;

  return (
    <a
      href={autodiagnosticoUrl(placement)}
      target="_blank"
      rel="sponsored noopener noreferrer"
      data-analytics-event={ANALYTICS_EVENTS.allyClicked}
      data-analytics-ally={ALLIES.autodiagnostico}
      data-analytics-placement={ANALYTICS_PLACEMENT[placement]}
      className={cn(frame, "transition-opacity hover:opacity-95 motion-reduce:transition-none", className)}
    >
      {image}
    </a>
  );
}
