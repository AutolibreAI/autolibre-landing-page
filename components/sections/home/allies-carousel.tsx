"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

const AUTOPLAY_MS = 5000;

type AlliesCarouselProps = {
  /** El `<h2>` de la sección, armado en el server: la isla solo lo ubica arriba del banner. */
  readonly heading: React.ReactNode;
  /** Un slide por aliado. El contenido de cada uno ya viene armado por el server. */
  readonly slides: readonly React.ReactNode[];
  readonly label: string;
  /** Rótulo "Publicidad" sobre el banner. */
  readonly adLabel: string;
  readonly prevLabel: string;
  readonly nextLabel: string;
  /** Un `aria-label` por punto, ya resuelto: una función no cruza el límite server/client. */
  readonly goToLabels: readonly string[];
};

/**
 * Flecha redonda a un costado del banner: 44px (objetivo táctil), centrada en
 * el alto. Desde `lg` va entera en el margen de la página (6vw, 60px o más):
 * las piezas de imagen llegan con texto hasta el borde y no hay que taparlo.
 * Entre `sm` y `lg` el margen no alcanza: va montada sobre el borde, mitad
 * afuera, y pisa 22px, menos que el padding de los slides. Debajo de `sm` se
 * navega deslizando y no se muestra. `z-10`: por encima del banner.
 */
const arrowButton =
  "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-card-line bg-card text-fg transition-colors hover:bg-card-muted motion-reduce:transition-none sm:flex";

/** Pestaña oculta: el autoplay no avanza banners que nadie ve. */
function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const getHidden = () => document.hidden;
const getHiddenOnServer = () => false;

/**
 * Isla cliente del carrusel de aliados: solo el control (índice, autoplay,
 * flechas, puntos). El heading y cada slide llegan armados desde
 * `AlliesSection` (server) como props, así el contenido no se mueve al
 * cliente y sigue en el HTML inicial.
 *
 * Layout (referencia de producto, 2026-11-26; flechas a los costados desde
 * AUT-154): el título arriba; debajo, el banner como tarjeta redondeada del
 * ancho del `Container` wide con el rótulo "Publicidad" y una flecha en cada
 * costado; debajo, los puntos centrados.
 *
 * Desplazamiento (2026-11-27): el carril es un scroll horizontal NATIVO con
 * scroll-snap, no un `transform`. Así el swipe con el dedo es el del
 * navegador (iOS Safari y Chrome Android): el scroll vertical de la página
 * sigue andando, el soltar de un swipe no dispara el click del link y no hay
 * handlers de touch hechos a mano. Flechas, puntos y autoplay mueven el carril
 * con `scrollTo`, y el slide activo se lee siempre de la posición del scroll.
 * En celular (debajo de `sm`) las flechas se ocultan: se navega deslizando y
 * los puntos quedan como indicador (y siguen siendo botones de 44px).
 *
 * Autoplay en loop (no es de las excepciones de `prefers-reduced-motion`
 * aprobadas en AGENTS.md): se desactiva con `matchMedia`, pero los slides
 * siguen navegables a mano. Se pausa con el mouse encima, con el foco
 * adentro, mientras el dedo toca el carril y con la pestaña oculta; cada
 * cambio de slide (también uno a mano) reinicia la cuenta de 5s.
 */
export function AlliesCarousel({ heading, slides, label, adLabel, prevLabel, nextLabel, goToLabels }: AlliesCarouselProps) {
  const [index, setIndex] = useState(0);
  // Lazy init (no `useEffect` + `setState`): evita un render extra solo para
  // leer la preferencia la primera vez.
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [paused, setPaused] = useState(false);
  const [touching, setTouching] = useState(false);
  const hidden = useSyncExternalStore(subscribeVisibility, getHidden, getHiddenOnServer);
  const trackRef = useRef<HTMLDivElement>(null);
  // Destino de un `scrollTo` smooth en curso: dos clicks rápidos en la flecha
  // avanzan dos slides aunque el scroll todavía no haya llegado al primero.
  const pendingRef = useRef<number | null>(null);
  const frameRef = useRef(0);
  // Espejo de `index` para el handler de scroll (solo lo escribe ese handler).
  const indexRef = useRef(0);
  // El foco estaba en el slide que dejó de ser el activo (ver el efecto de abajo).
  const followFocusRef = useRef(false);
  const total = slides.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const goTo = useCallback(
    (next: number) => {
      const track = trackRef.current;
      if (!track) return;
      const target = ((next % total) + total) % total;
      pendingRef.current = target;
      // Con reduced-motion, salto directo; si no, animado por el navegador.
      track.scrollTo({ left: target * track.clientWidth, behavior: reducedMotion ? "auto" : "smooth" });
    },
    [total, reducedMotion],
  );

  // Un `setTimeout` por slide (no un `setInterval`): cualquier cambio de
  // slide, también un swipe, reinicia la cuenta.
  useEffect(() => {
    if (reducedMotion || paused || touching || hidden || total < 2) return;
    const timer = setTimeout(() => goTo(index + 1), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [reducedMotion, paused, touching, hidden, total, index, goTo]);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  // Si el foco estaba en el slide que se fue (p. ej. Tab a su link y flechas
  // del teclado, que scrollean el carril), al quedar `inert` el foco cae al
  // `<body>`: lo pasamos al slide nuevo. El `tabindex` va solo mientras tiene
  // el foco: fijo, un tap en el banner lo enfocaba y pausaba el autoplay.
  useEffect(() => {
    if (!followFocusRef.current) return;
    followFocusRef.current = false;
    const slide = trackRef.current?.children[index] as HTMLElement | undefined;
    if (!slide) return;
    slide.setAttribute("tabindex", "-1");
    slide.addEventListener("blur", () => slide.removeAttribute("tabindex"), { once: true });
    slide.focus({ preventScroll: true });
  }, [index]);

  /** Slide activo = el que ocupa más de la mitad del carril (un cálculo por frame). */
  const onScroll = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      if (!track || track.clientWidth === 0) return;
      const current = Math.min(total - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)));
      if (pendingRef.current === current) pendingRef.current = null;
      if (current === indexRef.current) return;
      followFocusRef.current = track.children[indexRef.current]?.contains(document.activeElement) ?? false;
      indexRef.current = current;
      setIndex(current);
    });
  };

  const step = (delta: number) => goTo((pendingRef.current ?? index) + delta);

  return (
    <div
      role="region"
      aria-roledescription="carrusel"
      aria-label={label}
      // Hover solo con mouse: en celular, un tap emula un `mouseenter` sin
      // `mouseleave` y dejaba el autoplay pausado hasta tocar otra parte.
      onPointerEnter={(event) => event.pointerType === "mouse" && setPaused(true)}
      onPointerLeave={(event) => event.pointerType === "mouse" && setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {heading}

      <div className="relative mt-6">
        {total > 1 ? (
          <button
            type="button"
            aria-label={prevLabel}
            onClick={() => step(-1)}
            className={cn(arrowButton, "left-0 -translate-x-1/2 lg:-left-13 lg:translate-x-0")}
          >
            <Icon name="chevron-left" size={20} />
          </button>
        ) : null}

        <div className="relative overflow-hidden rounded-card">
          <div
            ref={trackRef}
            onScroll={onScroll}
            // El dedo manda: mientras toca el carril, el autoplay no corre ni le
            // pelea el gesto (y un dedo que toca corta el `scrollTo` en curso).
            onTouchStart={() => {
              pendingRef.current = null;
              setTouching(true);
            }}
            onTouchEnd={() => setTouching(false)}
            onTouchCancel={() => setTouching(false)}
            // `snap-mandatory` + `snap-always` (en cada slide): un swipe avanza
            // de a un banner, nunca queda a medias. `overscroll-x-contain`: en
            // los bordes no dispara el "atrás" del navegador ni scrollea afuera.
            className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scrollbar-none"
          >
            {slides.map((slide, position) => (
              <div
                key={position}
                role="group"
                aria-roledescription="diapositiva"
                aria-label={`${position + 1}/${total}`}
                // `inert` (no solo `aria-hidden`): sin esto, los links de un slide
                // fuera de pantalla seguían recibiendo foco con Tab.
                inert={position !== index}
                // `-outline-offset-2`: el slide puede recibir el foco (efecto de
                // arriba) y el carril recortaría un anillo hacia afuera.
                // `flex`: el banner se estira al alto del más alto, así el
                // carrusel no salta de alto al pasar de uno a otro.
                className="flex w-full shrink-0 snap-start snap-always focus-visible:-outline-offset-2"
              >
                {slide}
              </div>
            ))}
          </div>

          {/* Fondo oscuro translúcido: el rótulo cae sobre fondos de marca
              distintos (y sobre una foto en La Esquina del Neumático), así se
              lee igual sobre todos. `/70` y no `/45`: sobre una zona blanca de
              la foto, `/45` daba 3.35:1 (falla AA en texto de 12px); `/70` da
              8.5:1 en el peor caso. `pointer-events-none`: no tapa el link.
              Más arriba entre `xl` y `banner`: ahí la pieza de Mostajo es más
              chica y el rótulo le pisaba el "24 h". */}
          <p className="pointer-events-none absolute top-3 right-3 xl:top-1.5 banner:top-3 rounded-full bg-black/70 px-2.5 py-0.5 text-xs font-semibold text-white">
            {adLabel}
          </p>
        </div>

        {total > 1 ? (
          <button
            type="button"
            aria-label={nextLabel}
            onClick={() => step(1)}
            className={cn(arrowButton, "right-0 translate-x-1/2 lg:-right-13 lg:translate-x-0")}
          >
            <Icon name="chevron-right" size={20} />
          </button>
        ) : null}
      </div>

      {total > 1 ? (
        <div className="mt-3 flex justify-center gap-1">
          {slides.map((_, position) => (
            <button
              key={position}
              type="button"
              aria-label={goToLabels[position]}
              aria-current={position === index}
              onClick={() => goTo(position)}
              // 44×44 en celular (son el único control ahí); desde `sm`, el
              // ancho de siempre, al lado de las flechas.
              className="flex size-11 items-center justify-center sm:w-7"
            >
              <span
                className={cn(
                  "block h-2 rounded-full transition-all motion-reduce:transition-none",
                  position === index ? "w-6 bg-fg" : "w-2 bg-fg-subtle",
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
