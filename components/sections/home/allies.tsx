import Image from "next/image";
import { sectionTitle } from "@/components/marketing/styles";
import { AlliesCarousel } from "@/components/sections/home/allies-carousel";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/section";
import {
  ALLIES,
  ALLY_PLACEMENTS,
  ANALYTICS_EVENTS,
  type Ally,
  type AllyPlacement,
} from "@/lib/analytics/events";
import { homeContent } from "@/lib/content/home";
import { siteContent } from "@/lib/content/site";

/**
 * Carrusel de banners de aliados ("Beneficios"): cada uno es una pieza
 * publicitaria propia (no un simple logo), fiel a la pieza original de cada
 * aliado — color de marca exacto, logo de AutoLibre a la par del logo del
 * aliado. Esos colores son del partner, no del design system de AutoLibre:
 * van inline, a propósito (regla de los tokens de `@theme` en AGENTS.md,
 * punto 7 — último recurso justificado).
 *
 * Layout (referencia de producto, 2026-11-26; reemplaza el full-bleed del
 * 2026-11-17): sección `canvas` con el `Container` wide de siempre. Arriba,
 * el `<h2>` visible; el banner es una tarjeta redondeada de ese ancho, con el
 * rótulo "Publicidad" (vuelve: la referencia lo muestra) y una flecha en cada
 * costado (AUT-154); abajo, los puntos.
 *
 * El control (índice, autoplay, flechas, puntos) es la isla cliente
 * `AlliesCarousel`; el heading y cada banner se arman acá, en el server, y
 * viajan como props ya resueltos.
 */
export function AlliesSection() {
  const { title, carouselLabel, adLabel, prevLabel, nextLabel, goToLabel, slides } = homeContent.allies;
  const [asistir24, sinfotomultas, integrity, esquina, mostajo] = slides;

  return (
    // `canvas` como el panel de la app de abajo, que arranca con `pt-0`:
    // el `pb` de esta sección es el aire entre los dos.
    <Section id="aliados" tone="canvas" spacing="md" aria-labelledby="allies-title">
      <AlliesCarousel
        heading={
          <h2 key="allies-title" id="allies-title" className={sectionTitle}>
            {title}
          </h2>
        }
        label={carouselLabel}
        adLabel={adLabel}
        prevLabel={prevLabel}
        nextLabel={nextLabel}
        goToLabels={slides.map((_, position) => goToLabel(position + 1))}
        slides={[
          // Primero: es la promo con fecha de vencimiento (pedido 2026-11-25).
          <ImageAllySlide key={esquina.id} slide={esquina} ally={ALLIES.esquinaNeumatico} />,
          <Asistir24Slide key={asistir24.id} slide={asistir24} />,
          <SinFotomultasSlide key={sinfotomultas.id} slide={sinfotomultas} />,
          <IntegritySlide key={integrity.id} slide={integrity} />,
          // Último (pedido de producto, 2026-11-30).
          <ImageAllySlide key={mostajo.id} slide={mostajo} ally={ALLIES.mostajo} />,
        ]}
      />
    </Section>
  );
}

/**
 * Alto del carrusel desde 1280px (`xl`; hasta el 2026-12-17 era desde
 * 1440px, y en notebooks la pieza vertical quedaba sobre negro): el de las
 * piezas de imagen (4:1), que ocupan el banner entero sin franjas. Lo da la imagen
 * misma (`w-full h-auto` en `ImageAllySlide`) y el carril estira a los demás
 * a ese alto; acá solo se suelta el mínimo de 480px. Los banners armados con
 * código tienen que entrar en 4:1 del ancho de la tarjeta, con barra de
 * scroll: ~278px de alto a 1280px y ~313px a 1440px. Si uno necesita más, el
 * carrusel crece y la pieza queda con una franja negra arriba y abajo, nunca
 * recortada. Por eso entre `xl` y `banner` (1440px) van un paso más
 * compactos, y desde `banner` vuelven a su tamaño.
 * Abajo de 1280px, `min-h-120` en todos los anchos. En celular era
 * `min-h-150` (600px) y, con la barra del navegador y el header sticky, el
 * banner no entraba entero en pantalla (feedback de producto, 2026-11-27):
 * ahí el alto lo pone el banner más alto (el carril del carrusel estira a
 * todos al mismo alto, así no salta), y los banners armados con código
 * llevan menos padding y tipografía un paso más chica debajo de `sm`.
 */
const DESKTOP_HEIGHT = "xl:min-h-0";

/**
 * Medición de un link de aliado (`ally_clicked`) con el listener delegado de
 * `AnalyticsEvents`: los banners siguen siendo Server Components.
 */
function allyAnalytics(
  ally: Ally,
  placement: AllyPlacement = ALLY_PLACEMENTS.homeAllies,
): Record<`data-${string}`, string> {
  return {
    "data-analytics-event": ANALYTICS_EVENTS.allyClicked,
    "data-analytics-ally": ally,
    "data-analytics-placement": placement,
  };
}

/** Padding de los banners armados con código (antes lo daba un `Container`). */
const SLIDE_PADDING = "px-6 sm:px-10 md:px-12 lg:px-16";

type Asistir24SlideData = (typeof homeContent.allies.slides)[0];
type SinFotomultasSlideData = (typeof homeContent.allies.slides)[1];
type IntegritySlideData = (typeof homeContent.allies.slides)[2];
/** Banner armado como imagen por el aliado: La Esquina del Neumático, Mostajo. */
type ImageAllySlideData = (typeof homeContent.allies.slides)[3] | (typeof homeContent.allies.slides)[4];

/** Logo de AutoLibre: ícono verde + "AutoLibre" blanco + ".AI" verde (la pieza original lo usa así, nunca el isologo todo blanco). */
function AutoLibreMark({ className }: { readonly className?: string }) {
  return (
    <Image
      src="/brand/lockup-dark.png"
      alt="AutoLibre.AI"
      width={140}
      height={32}
      sizes="140px"
      unoptimized
      className={className ?? "h-6 w-auto"}
    />
  );
}

function Asistir24Slide({ slide }: { readonly slide: Asistir24SlideData }) {
  const { externalHint } = siteContent.nav;

  return (
    <article
      aria-labelledby="allies-asistir24-title"
      /* #005EBA: azul de marca de Asistir24. */
      style={{ background: "#005EBA" }}
      // `min-h-120`: la misma en todos los banners (ver `DESKTOP_HEIGHT`).
      className={`relative flex w-full min-h-120 flex-col text-white sm:flex-row sm:items-stretch ${DESKTOP_HEIGHT}`}
    >
      {/* Panel de la izquierda: ~2/7 del ancho desde `lg`, como la pieza
          original. Entre `sm` y `lg` la tarjeta es angosta y 2/7 no alcanza
          para el "24" y el botón: ahí va 2/5. */}
      <div
        /* #F45C9D / #14102B: rosa y tinta de marca de Asistir24. */
        style={{ background: "#F45C9D", color: "#14102B" }}
        className="flex flex-col items-start justify-center gap-2 px-6 py-5 sm:w-2/5 sm:shrink-0 sm:gap-5 sm:py-6 md:px-8 lg:w-2/7 lg:gap-6 lg:px-10 xl:gap-5"
      >
        <p className="font-display text-5xl leading-none font-extrabold sm:text-7xl md:text-8xl lg:text-9xl xl:text-8xl banner:text-9xl">{slide.bigNumber}</p>
        <p className="font-display text-xl leading-tight font-bold sm:text-2xl lg:text-3xl xl:text-2xl banner:text-3xl">{slide.bigNumberLabel}</p>
        <a
          href={slide.badgeCta.href}
          target="_blank"
          rel="noopener noreferrer"
          {...allyAnalytics(ALLIES.asistir24)}
          style={{ background: "#14102B" }}
          className="mt-1 inline-flex h-11 items-center gap-2.5 rounded-field px-5 font-display text-base font-bold whitespace-nowrap text-white transition hover:opacity-90 xl:h-12 xl:px-6 xl:text-lg"
        >
          <Icon name="phone" size={20} />
          {slide.badgeCta.label}
          <span className="sr-only"> {externalHint}</span>
        </a>
      </div>

      <div className={`flex flex-1 flex-col justify-center ${SLIDE_PADDING}`}>
        <div className="flex w-full flex-col justify-center gap-3 py-6 sm:gap-5 sm:py-12 md:py-14 xl:gap-4 xl:py-6 banner:gap-5">
          <div className="flex items-center gap-3">
            <AutoLibreMark />
            {/* `/80`: con `/50` daba 2.73:1 sobre el azul (Lighthouse mide
                el contraste aunque sea `aria-hidden`); `/80` da 4.64:1. */}
            <span aria-hidden="true" className="font-display text-lg font-semibold text-white/80">
              ×
            </span>
            <Image
              src={slide.partnerLogo.src}
              alt={slide.partnerLogo.alt}
              width={slide.partnerLogo.width}
              height={slide.partnerLogo.height}
              sizes="80px"
              unoptimized
              className="h-10 w-auto object-contain"
            />
          </div>
          <h3 id="allies-asistir24-title" className="font-display text-2xl leading-tight font-bold sm:text-3xl md:text-4xl lg:text-5xl xl:text-4xl banner:text-5xl">
            {slide.headline}
          </h3>
          <p className="max-w-150 text-base text-white/90 md:text-lg xl:text-base banner:text-lg">{slide.description}</p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex h-11 items-center rounded-full border-2 border-white px-5 font-display text-sm font-semibold whitespace-nowrap">
              {slide.steps[0]}
            </span>
            {/* #F45C9D: rosa de marca de Asistir24. */}
            <span className="shrink-0" style={{ color: "#F45C9D" }}>
              <Icon name="arrow-right" size={20} />
            </span>
            {/* #005EBA: azul de marca de Asistir24. */}
            <span
              style={{ color: "#005EBA" }}
              className="flex h-11 items-center rounded-full bg-white px-5 font-display text-sm font-bold whitespace-nowrap"
            >
              {slide.steps[1]}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

function SinFotomultasSlide({ slide }: { readonly slide: SinFotomultasSlideData }) {
  const { externalHint } = siteContent.nav;
  const highlightIndex = slide.headlineHighlight ? slide.headline.indexOf(slide.headlineHighlight) : -1;
  const before = highlightIndex >= 0 ? slide.headline.slice(0, highlightIndex) : slide.headline;
  const highlight = highlightIndex >= 0 ? slide.headline.slice(highlightIndex) : "";

  return (
    <article
      aria-labelledby="allies-sinfotomultas-title"
      /* #14171F: fondo de marca de Sin Fotomultas. */
      style={{ background: "#14171F" }}
      className={`relative flex w-full min-h-120 flex-col justify-center text-white ${DESKTOP_HEIGHT}`}
    >
      <div className={`flex w-full flex-col gap-10 py-8 lg:flex-row lg:items-center sm:py-16 md:py-20 xl:py-6 ${SLIDE_PADDING}`}>
        <div className="flex flex-1 flex-col gap-5 xl:gap-4 banner:gap-5">
          {/* Debajo de `sm`, logos más chicos: el de Sin Fotomultas es muy
              ancho (10:1) y a 24px de alto el de AutoLibre quedaba cortado.
              `flex-wrap`: en pantallas de 320px baja a otra línea. */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Image
              src={slide.partnerLogo.src}
              alt={slide.partnerLogo.alt}
              width={slide.partnerLogo.width}
              height={slide.partnerLogo.height}
              sizes="140px"
              unoptimized
              className="h-4 w-auto object-contain sm:h-6"
            />
            {/* `/70`: con `/40` daba 3.82:1 sobre #14171F; `/70` da 9.17:1. */}
            <span aria-hidden="true" className="font-display text-lg font-semibold text-white/70">
              ×
            </span>
            <AutoLibreMark className="h-4 w-auto sm:h-6" />
          </div>

          {/* `xl:max-w-none`: en una línea. En dos, este banner medía 363px a
              1440px y estiraba el carrusel más que las piezas 4:1. */}
          <h3
            className="max-w-150 font-display text-3xl leading-tight font-bold md:text-5xl xl:max-w-none xl:text-4xl banner:text-5xl"
            id="allies-sinfotomultas-title"
          >
            {before}
            {/* #EFC91F: amarillo de marca de Sin Fotomultas. */}
            <span style={{ color: "#EFC91F" }}>{highlight}</span>
          </h3>
          <p className="max-w-125 text-base leading-relaxed text-white/75 md:text-lg xl:text-base banner:text-lg">{slide.description}</p>

          <div className="mt-1 flex flex-wrap items-center gap-4">
            <a
              href={slide.cta.href}
              target="_blank"
              rel="noopener noreferrer"
              {...allyAnalytics(ALLIES.sinFotomultas)}
              style={{ background: "#EFC91F", color: "#14171F" }}
              className="inline-flex h-11 items-center gap-2.5 rounded-field px-5 font-display text-base font-semibold transition hover:opacity-90"
            >
              {slide.cta.label}
              <Icon name="arrow-right" size={18} />
              <span className="sr-only"> {externalHint}</span>
            </a>
            <span className="inline-flex items-center gap-2 text-sm text-white/60">
              {/* #EFC91F: amarillo de marca de Sin Fotomultas. */}
              <span style={{ color: "#EFC91F" }}>
                <Icon name="shield-check" size={18} />
              </span>
              {slide.note.label}: {slide.note.value} {slide.note.unit}
            </span>
          </div>
        </div>

        {/* Tarjeta decorativa (pieza original): solo desde `lg`. Ahora el
            banner es una tarjeta del ancho del contenido, y más angosto el
            texto quedaba en una columna de ~150px. */}
        <div aria-hidden="true" className="relative hidden w-72 shrink-0 self-center lg:block">
          <div className="-rotate-3 rounded-card bg-white p-6 text-[#14171F] shadow-xl">
            <p className="font-display text-xs font-bold tracking-widest uppercase">Acta de infracción</p>
            <div className="mt-4 flex flex-col gap-2.5">
              <span className="block h-2.5 w-[90%] rounded-field bg-ink/10" />
              <span className="block h-2.5 w-[70%] rounded-field bg-ink/10" />
              <span className="block h-2.5 w-[80%] rounded-field bg-ink/10" />
              <span className="block h-2.5 w-[55%] rounded-field bg-ink/10" />
            </div>
          </div>
          <div
            style={{ background: "#EFC91F", color: "#14171F" }}
            className="absolute -right-6 -bottom-6 flex size-28 rotate-6 flex-col items-center justify-center rounded-full text-center"
          >
            <span className="font-display text-sm leading-tight font-semibold">{slide.note.label}</span>
            <span className="font-display text-2xl leading-tight font-extrabold whitespace-nowrap">{slide.note.value}</span>
            <span className="font-display text-sm leading-tight font-semibold">{slide.note.unit}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function IntegritySlide({ slide }: { readonly slide: IntegritySlideData }) {
  return (
    <article
      aria-labelledby="allies-integrity-title"
      /* Degradé de marca de Intēgrity (azules). */
      style={{
        background: "radial-gradient(ellipse 70% 90% at 55% 35%, #3F8EF2 0%, #1C60D2 45%, #0A3A96 100%)",
      }}
      // `min-h-120`: la misma en todos los banners (ver `DESKTOP_HEIGHT`).
      className={`relative flex w-full min-h-120 flex-col justify-center text-white ${DESKTOP_HEIGHT}`}
    >
      <div className={`flex w-full flex-col gap-6 py-8 sm:gap-8 md:flex-row md:items-center sm:py-16 md:py-20 xl:py-6 ${SLIDE_PADDING}`}>
        <div className="flex flex-1 flex-col gap-5">
          <p className="inline-flex w-fit items-center rounded-full border-2 border-white/60 px-4 py-2 font-display text-xs font-semibold tracking-wide uppercase sm:text-sm">
            {slide.eyebrow}
          </p>

          <div className="flex flex-wrap items-end gap-6">
            <p className="font-display text-6xl leading-none font-extrabold tracking-tight sm:text-7xl md:text-8xl">
              {slide.discount}
              <span className="ml-1.5 text-3xl sm:text-4xl md:text-5xl">{slide.discountUnit}</span>
            </p>
            <div className="flex flex-col items-start gap-2">
              <span className="font-display text-base font-semibold tracking-wide uppercase">{slide.planLabel}</span>
              {/* #0A3A96 / #6FE3F5: azul y celeste de marca de Intēgrity. */}
              <span
                style={{ background: "#0A3A96", color: "#6FE3F5" }}
                className="inline-flex items-center rounded-field px-4 py-2 font-display text-xl font-extrabold tracking-wide whitespace-nowrap"
              >
                {slide.installments}
              </span>
            </div>
          </div>

          <h3 id="allies-integrity-title" className="sr-only">
            {slide.partnerLogo.alt}: {slide.installments} {slide.planLabel}
          </h3>
          <p className="max-w-125 text-base text-white/85 md:text-lg xl:text-base banner:text-lg">{slide.description}</p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-4 md:w-60">
          <Image
            src={slide.partnerLogo.src}
            alt={slide.partnerLogo.alt}
            width={slide.partnerLogo.width}
            height={slide.partnerLogo.height}
            sizes="160px"
            className="h-8 w-auto object-contain"
          />
          {/* #0A3A96: azul de marca de Intēgrity. */}
          {slide.cta.href ? (
            <a
              href={slide.cta.href}
              target="_blank"
              rel="noopener noreferrer"
              {...allyAnalytics(ALLIES.integrity)}
              style={{ color: "#0A3A96" }}
              className="inline-flex h-11 items-center gap-2.5 rounded-field bg-white px-5 font-display text-base font-bold transition hover:opacity-90"
            >
              {slide.cta.label}
              <Icon name="arrow-right" size={18} />
            </a>
          ) : (
            // Sin URL confirmada todavía (ver comentario en lib/content/home.ts):
            // `<button>` realmente deshabilitado (no un `<span>` con estilos de
            // botón), para que un lector de pantalla lo anuncie como lo que es.
            <button
              type="button"
              disabled
              style={{ color: "#0A3A96" }}
              className="inline-flex h-11 cursor-not-allowed items-center gap-2.5 rounded-field bg-white px-5 font-display text-base font-bold"
            >
              {slide.cta.label}
              <Icon name="arrow-right" size={18} />
            </button>
          )}
          <span className="inline-flex items-center gap-2 text-sm text-white/70">
            Aliado de
            <AutoLibreMark className="h-5 w-auto" />
          </span>
        </div>
      </div>
    </article>
  );
}

/**
 * Banner de imagen (La Esquina del Neumático, Mostajo): la pieza la manda el
 * aliado ya armada como imagen (texto incluido), una para escritorio y otra
 * para celular, cada una con su propio link (en La Esquina, `utm_content`
 * distinto; en Mostajo, el mismo WhatsApp). Por eso son DOS links y no un
 * `<picture>`: con un solo `<a>` no se puede cambiar el `href` por pantalla.
 * El que no corresponde queda `hidden` (fuera del árbol de accesibilidad y,
 * con `loading="lazy"`, su imagen no se descarga).
 *
 * La de celular va hasta 1280px: más angosto, el alto de la de escritorio
 * (4:1) no alcanza para el contenido de los otros banners.
 *
 * Desde 1280px la pieza va a lo ancho de la tarjeta y con su proporción: da
 * el alto de todo el carrusel (`DESKTOP_HEIGHT`). Nunca `object-cover`: las
 * piezas traen logos, texto y botón cerca de los bordes y los recortaba.
 * Abajo, la de celular va centrada sobre negro (en celular, sobre su `bleed`). Todo el banner es el link.
 */
function ImageAllySlide({ slide, ally }: { readonly slide: ImageAllySlideData; readonly ally: Ally }) {
  const { externalHint } = siteContent.nav;
  const headingId = `allies-${slide.id}-title`;
  const pieces = [
    {
      key: "mobile",
      placement: ALLY_PLACEMENTS.homeAlliesMobile,
      piece: slide.mobile,
      // Debajo de `sm` la pieza ocupa todo el ancho y, si otro banner es más
      // alto, le queda una franja arriba y abajo: la sigue su propio `bleed`.
      link: "xl:hidden max-sm:bg-(image:--piece-bleed)",
      style: { "--piece-bleed": slide.mobile.bleed } as React.CSSProperties,
      image: "h-auto w-full sm:h-120 sm:w-auto",
      // Abajo de `sm`, el ancho de la tarjeta (`Container` wide: 88vw);
      // desde `sm`, 480px de alto a 780:1200 = 312px de ancho.
      sizes: "(min-width: 640px) 312px, 88vw",
    },
    {
      key: "desktop",
      placement: ALLY_PLACEMENTS.homeAlliesDesktop,
      piece: slide.desktop,
      link: "hidden xl:flex",
      style: undefined,
      image: "h-auto w-full",
      // Solo desde 1280px: la tarjeta es el `Container` wide (88vw, tope 1440px).
      sizes: "min(88vw, 1440px)",
    },
  ] as const;

  return (
    <article
      aria-labelledby={headingId}
      className={`relative flex h-full w-full min-h-120 flex-col bg-black ${DESKTOP_HEIGHT}`}
    >
      <h3 id={headingId} className="sr-only">
        {slide.title}
      </h3>
      {pieces.map(({ key, placement, piece, link, style, image, sizes }) => (
        <a
          key={key}
          href={piece.href}
          target="_blank"
          rel="sponsored noopener noreferrer"
          {...allyAnalytics(ally, placement)}
          style={style}
          className={`relative flex w-full flex-1 items-center justify-center overflow-hidden transition hover:opacity-95 ${link}`}
        >
          <Image
            src={piece.src}
            width={piece.width}
            height={piece.height}
            alt={`${slide.alt} ${externalHint}`}
            // Optimizada por Next (WebP al tamaño que se muestra) y no el
            // original: la pieza de celular pesaba 224 KB y en computadora se
            // ve a 312×480 (PageSpeed, 2026-11-30). Calidad 90 y no la de 75
            // por defecto: a 75 el texto de la pieza perdía nitidez
            // (habilitada en `images.qualities` de `next.config.ts`).
            sizes={sizes}
            quality={90}
            className={image}
          />
        </a>
      ))}
    </article>
  );
}
