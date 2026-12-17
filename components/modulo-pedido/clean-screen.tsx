"use client";

import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Por qué se cerró: la X / Esc antes de enviar (`"close"`), "Cambiar"
 * (`"change"`) o después de enviar (`"done"`: el módulo vuelve a cero).
 */
export type CleanScreenCloseReason = "close" | "change" | "done";

/**
 * Marca el título de cada fase (un `h2` con `tabIndex={-1}`): recibe el foco
 * al abrir (fase `form`) y al pasar a la confirmación (fase `sent`). Va como
 * atributo: el shell lo busca en su contenido, sin que cada fase le pase un
 * ref.
 */
export const CLEAN_SCREEN_HEADING = { "data-clean-screen-heading": "" } as const;

/**
 * Lo que la isla que monta el shell le puede pedir, desde sus event handlers
 * (nunca durante el render), por `handleRef`.
 */
export type CleanScreenHandle = {
  /** Los campos salen escalonados y entra la confirmación. */
  readonly showSuccess: () => void;
  /** `false` si la capa se está cerrando o el envío ya se registró. */
  readonly canSubmit: () => boolean;
  /** Cierra la capa (la X, Esc, "Volver al inicio"). */
  readonly close: () => void;
};

type CleanScreenProps = {
  /** Rect de la barra del módulo al tocar su botón (el "First" del FLIP). */
  readonly from: DOMRect;
  /** Rect actual de la barra del módulo (vuelta y resize). */
  readonly getOriginRect: () => DOMRect | null;
  readonly labels: {
    /** `aria-label` de la X. */
    readonly close: string;
    /** Botón de la barra resumen: vuelve a la barra del módulo. */
    readonly change: string;
    /** Lo que lee un lector de pantalla antes del resumen. */
    readonly summaryLabel: string;
  };
  /**
   * Lo que se cargó en la barra del módulo, en el mismo orden y con la misma
   * forma (el primero ancho, el segundo angosto), ya como texto.
   */
  readonly summary: readonly [SummaryItem, SummaryItem];
  /** Envío en vuelo: la X, Esc y "Cambiar" no cierran. */
  readonly busy: boolean;
  /** Terminó la animación de cierre. */
  readonly onClosed: (reason: CleanScreenCloseReason) => void;
  /** La confirmación ya está en pantalla. */
  readonly onSuccessShown?: () => void;
  /**
   * Fase del form. Los bloques que entran (y salen) escalonados llevan
   * `data-stagger`; el contenedor de arriba ya trae el margen.
   */
  readonly form: React.ReactNode;
  /** Fase enviada. Los bloques que entran escalonados llevan `data-success`. */
  readonly sent: React.ReactNode;
  /** Se llena con el `CleanScreenHandle` mientras la capa está montada. */
  readonly handleRef: React.Ref<CleanScreenHandle>;
};

type SummaryItem = { readonly label: string; readonly value: string };

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Lleva al final las animaciones en curso. Las infinitas (el spinner de la
 * patente o de una foto) se saltean: `finish()` sobre una de ellas tira
 * `InvalidStateError` y la capa no cerraba o la confirmación no aparecía.
 */
function finishAnimations(element: Element) {
  element.getAnimations({ subtree: true }).forEach((animation) => {
    if (animation.effect?.getComputedTiming().endTime === Infinity) return;
    animation.finish();
  });
}

/**
 * "Pantalla limpia" del módulo de pedido: el segundo paso de Taller
 * (`RequestFlowOverlay`) y de las consultas de Seguros y Financiación
 * (`ModuloConsultaForm`). Al tocar el botón de la barra, la página "se
 * limpia": una capa fija de `bg-card` tapa todo (header incluido), la barra
 * sube con una animación FLIP hasta arriba (ya como resumen, sin inputs) y
 * los campos entran escalonados. No es un modal: no hay backdrop, tarjeta ni
 * `role="dialog"`; es la página transformándose. Mientras está abierta, el
 * resto del `<body>` queda `inert` y el scroll bloqueado.
 *
 * El shell solo pinta y anima: el estado del pedido y su envío viven en la
 * isla que lo monta (`form` / `sent`). Al registrarse el envío
 * (`handleRef.current.showSuccess()`), los campos salen escalonados y la confirmación aparece en
 * la misma capa. La X, Esc o "Volver al inicio" cierran.
 *
 * Animación: Web Animations API, sin CSS nuevo. Con
 * `prefers-reduced-motion: reduce` no corre ninguna: el cambio es instantáneo.
 */
export function CleanScreen(props: CleanScreenProps) {
  // Solo existe en el cliente (se monta por un click): el portal va directo
  // a `<body>` para que ningún ancestro con `transform` rompa el `fixed`.
  return createPortal(<CleanScreenSurface {...props} />, document.body);
}

function CleanScreenSurface({
  from,
  getOriginRect,
  labels,
  summary,
  busy,
  onClosed,
  onSuccessShown,
  form,
  sent,
  handleRef,
}: CleanScreenProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  // El envío ya quedó registrado (aunque la confirmación todavía no se vea):
  // desde acá, cerrar siempre es `"done"` y el módulo vuelve a cero.
  const succeededRef = useRef(false);
  const [phase, setPhase] = useState<"form" | "sent">("form");
  // Ancho de la barra del módulo: la barra sube sin cambiar de tamaño y la
  // columna de campos usa el mismo. Se recalcula con el resize.
  const [width, setWidth] = useState(from.width);

  function focusHeading() {
    contentRef.current
      ?.querySelector<HTMLElement>("[data-clean-screen-heading]")
      ?.focus({ preventScroll: true });
  }

  // ── Montaje: bloqueo de scroll, `inert` del resto y animación de entrada ──
  useLayoutEffect(() => {
    const root = rootRef.current;
    const html = document.documentElement;
    const scrollY = window.scrollY;
    const previous = { overflow: html.style.overflow, paddingRight: html.style.paddingRight };
    // Compensa el ancho de la barra de scroll: sin esto, al ocultarla la
    // página se corre unos px debajo de la capa.
    const scrollbar = window.innerWidth - html.clientWidth;
    html.style.overflow = "hidden";
    if (scrollbar > 0) html.style.paddingRight = `${scrollbar}px`;

    // No es un dialog, pero el foco y los lectores de pantalla no se escapan
    // a la página tapada.
    const inerted: Element[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child === root || child.hasAttribute("inert")) continue;
      child.setAttribute("inert", "");
      inerted.push(child);
    }

    focusHeading();

    if (!prefersReducedMotion()) {
      const bar = barRef.current;
      const last = bar?.getBoundingClientRect();
      if (bar && last) {
        bar.animate(
          [
            { transform: `translate(${from.left - last.left}px, ${from.top - last.top}px)` },
            { transform: "none" },
          ],
          { duration: 560, delay: 80, easing: EASE_OUT, fill: "both" },
        );
      }
      bgRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 280,
        easing: "ease-out",
        fill: "both",
      });
      closeRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 240,
        delay: 320,
        fill: "both",
      });
      root?.querySelectorAll<HTMLElement>("[data-stagger]").forEach((element, index) => {
        element.animate(
          [
            { opacity: 0, transform: "translateY(16px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 380, delay: 420 + index * 70, easing: EASE_OUT, fill: "both" },
        );
      });
    }

    return () => {
      for (const child of inerted) child.removeAttribute("inert");
      html.style.overflow = previous.overflow;
      html.style.paddingRight = previous.paddingRight;
      // `globals.css` pone `scroll-behavior: smooth`: la vuelta es instantánea.
      window.scrollTo({ top: scrollY, behavior: "instant" });
    };
    // Solo al montar: `from` es la foto del momento del click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resize (rotar el celular, achicar la ventana): la barra del módulo cambia
  // de ancho y la de acá la sigue.
  useEffect(() => {
    function onResize() {
      const rect = getOriginRect();
      if (rect) setWidth(rect.width);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [getOriginRect]);

  /**
   * Salida: la entrada al revés (la barra baja a su lugar en el módulo). Si
   * la barra ya no se ve (la persona scrolleó la confirmación), un fundido de
   * toda la capa: volar desde fuera de pantalla no se entiende.
   */
  const leave = useCallback(
    (done: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      const root = rootRef.current;
      if (!root || prefersReducedMotion()) {
        done();
        return;
      }
      finishAnimations(root);
      const animations: Animation[] = [];
      const barVisible = (barRef.current?.getBoundingClientRect().bottom ?? 0) > 0;

      if (!barVisible) {
        animations.push(
          root.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 300,
            easing: "ease-in",
            fill: "forwards",
          }),
        );
      } else {
        root.querySelectorAll<HTMLElement>("[data-stagger], [data-success]").forEach((element) => {
          animations.push(
            element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }),
          );
        });
        const closeButton = closeRef.current;
        if (closeButton) {
          animations.push(
            closeButton.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }),
          );
        }
        const bar = barRef.current;
        const target = getOriginRect();
        if (bar && target) {
          const current = bar.getBoundingClientRect();
          animations.push(
            bar.animate(
              [
                { transform: "none" },
                {
                  transform: `translate(${target.left - current.left}px, ${target.top - current.top}px)`,
                },
              ],
              { duration: 460, delay: 80, easing: EASE_OUT, fill: "forwards" },
            ),
          );
        }
        if (bgRef.current) {
          animations.push(
            bgRef.current.animate([{ opacity: 1 }, { opacity: 0 }], {
              duration: 300,
              delay: 260,
              easing: "ease-in",
              fill: "forwards",
            }),
          );
        }
      }
      Promise.all(animations.map((animation) => animation.finished)).then(done, done);
    },
    [getOriginRect],
  );

  const close = useCallback(
    (reason: "close" | "change") => {
      if (busy) return;
      const finalReason: CleanScreenCloseReason = succeededRef.current ? "done" : reason;
      leave(() => onClosed(finalReason));
    },
    [leave, onClosed, busy],
  );

  // Confirmación en pantalla: arriba de todo, foco al título (que se lee
  // dentro de un `role="status"`) y entrada escalonada.
  useLayoutEffect(() => {
    if (phase !== "sent") return;
    const root = rootRef.current;
    if (root) root.scrollTop = 0;
    focusHeading();
    onSuccessShown?.();
    if (prefersReducedMotion()) return;
    root?.querySelectorAll<HTMLElement>("[data-success]").forEach((element, index) => {
      element.animate(
        [
          { opacity: 0, transform: "translateY(16px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 380, delay: index * 80, easing: EASE_OUT, fill: "both" },
      );
    });
    // Solo al pasar a la confirmación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** Los campos salen escalonados (hacia arriba) y entra la confirmación. */
  function showSuccess() {
    succeededRef.current = true;
    const content = contentRef.current;
    if (!content || prefersReducedMotion()) {
      setPhase("sent");
      return;
    }
    finishAnimations(content);
    const animations = Array.from(content.querySelectorAll<HTMLElement>("[data-stagger]")).map(
      (element, index) =>
        element.animate(
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: "translateY(-12px)" },
          ],
          { duration: 220, delay: index * 40, easing: "ease-in", fill: "forwards" },
        ),
    );
    Promise.all(animations.map((animation) => animation.finished)).then(
      () => setPhase("sent"),
      () => setPhase("sent"),
    );
  }

  // Esc cierra, como el resto de las superficies que tapan la página.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close("close");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close]);

  useImperativeHandle(handleRef, () => ({
    showSuccess,
    canSubmit: () => !closingRef.current && !succeededRef.current,
    close: () => close("close"),
  }));

  const cell = "flex min-w-0 flex-col md:justify-center";
  const summaryValue = "truncate text-base text-fg";
  const [first, second] = summary;

  return (
    <div ref={rootRef} className="fixed inset-0 z-60 overflow-y-auto overscroll-contain text-left">
      {/* La "página limpia": solo fondo, sin tarjeta ni backdrop.
          `pointer-events-none` es obligatorio: un hijo `fixed` encadena el
          scroll (rueda/trackpad/touch) al viewport, que está bloqueado, y no a
          esta capa. Sin él, scrollear sobre los costados no hacía nada. */}
      <div ref={bgRef} aria-hidden="true" className="pointer-events-none fixed inset-0 bg-card" />

      <button
        ref={closeRef}
        type="button"
        onClick={() => close("close")}
        disabled={busy}
        aria-label={labels.close}
        className="fixed top-3 right-3 z-10 flex size-11 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-card-muted hover:text-fg disabled:opacity-50 motion-reduce:transition-none md:top-5 md:right-5"
      >
        {/* El set de `Icon` no tiene "cerrar". */}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <div
        className="relative mx-auto w-full px-4 pt-17 pb-12 md:pt-20"
        // Ancho de la barra del módulo (+ el gutter de 16px por lado).
        style={{ maxWidth: width + 32 }}
      >
        {/* Barra resumen: la misma forma que la del módulo, sin inputs ni
            submit. "Cambiar" vuelve a la barra con el foco en su primer campo. */}
        <div
          ref={barRef}
          className="flex flex-col overflow-hidden rounded-panel border border-control-line-strong bg-card md:h-18 md:flex-row md:items-center md:overflow-visible md:rounded-full md:pr-2"
        >
          <p className="sr-only">{labels.summaryLabel}</p>
          {/* `ph-no-capture`: lo que cargó la persona, fuera de un input,
              queda fuera de la grabación de sesiones. */}
          <dl className="ph-no-capture flex min-w-0 flex-1 flex-col md:flex-row md:self-stretch">
            <div className={cn(cell, "border-b border-card-line px-4.5 pt-3 pb-2.5 md:flex-8 md:border-b-0 md:py-0 md:pr-4 md:pl-7")}>
              <dt className="text-xs font-semibold text-fg">{first.label}</dt>
              <dd className={summaryValue}>{first.value}</dd>
            </div>
            <span aria-hidden="true" className="hidden h-9 w-px shrink-0 self-center bg-control-line md:block" />
            <div className={cn(cell, "px-4.5 pt-3 pb-2.5 md:flex-5 md:py-0 md:pr-4 md:pl-6")}>
              <dt className="text-xs font-semibold text-fg">{second.label}</dt>
              <dd className={summaryValue}>{second.value}</dd>
            </div>
          </dl>
          <Button
            type="button"
            variant="outline"
            size="56"
            onClick={() => close("change")}
            disabled={busy}
            // Enviado, ya no hay qué cambiar: `invisible` (no se ve ni se
            // enfoca) y no `hidden`, para que la barra no cambie de forma.
            className={cn(
              "mx-2 mb-2 h-13 shrink-0 rounded-card md:m-0 md:h-14 md:rounded-full",
              phase === "sent" && "invisible",
            )}
          >
            {labels.change}
          </Button>
        </div>

        <div ref={contentRef} className="mt-7">
          {phase === "sent" ? sent : form}
        </div>
      </div>
    </div>
  );
}
