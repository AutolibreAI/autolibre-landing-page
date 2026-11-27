"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LAYOUT_IDS } from "@/components/layout/ids";
import { announceHeaderDisclosure } from "@/lib/navigation/header-disclosure";

type HomeLogoLinkProps = Omit<React.ComponentProps<typeof Link>, "href" | "onClick">;

/** Id con el que este link "abre" un panel del header: así se cierran los demás. */
const DISCLOSURE_ID = "home-logo";

/**
 * Link del logo al inicio. Es un `<a href="/">` real (anda sin JS, en pestaña
 * nueva y con ctrl/cmd/shift/alt o la rueda: esos clicks no se tocan). Lo
 * único que agrega es el caso "ya estoy en el Home":
 *
 * Next 16 NO scrollea al navegar a la misma ruta (`/` → `/`, `/#aliados` →
 * `/`): no se crean segmentos nuevos, así que no hay `scrollRef` y la página
 * queda donde estaba. Acá se sube al tope a mano (`smooth`, o `auto` con
 * `prefers-reduced-motion`), se saca el hash con `replaceState` (sin sumar
 * una entrada al historial), se cierran los paneles del header y el foco va
 * al `<main>` (el destino de "Saltar al contenido"), sin mover el scroll.
 */
export function HomeLogoLink({ children, ...props }: HomeLogoLinkProps) {
  const pathname = usePathname();

  function onClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (
      pathname !== "/" ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();

    announceHeaderDisclosure(DISCLOSURE_ID);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });

    if (window.location.hash) {
      // `history.state` tal cual: Next guarda ahí el estado de su router.
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }

    focusMain();
  }

  return (
    <Link href="/" onClick={onClick} {...props}>
      {children}
    </Link>
  );
}

/**
 * Foco al `<main>` sin scrollear (la subida ya está en curso), para que el
 * teclado y el lector de pantalla sigan desde el inicio del contenido. No es
 * enfocable: lleva `tabindex="-1"` solo mientras tiene el foco, así no se
 * vuelve una parada del Tab. Tampoco lleva anillo mientras tanto: no es un
 * control y el contorno envolvería la página entera.
 */
function focusMain() {
  const main = document.getElementById(LAYOUT_IDS.main);
  if (!main) return;
  if (!main.hasAttribute("tabindex")) {
    main.setAttribute("tabindex", "-1");
    main.style.outline = "none";
    main.addEventListener(
      "blur",
      () => {
        main.removeAttribute("tabindex");
        main.style.removeProperty("outline");
      },
      { once: true },
    );
  }
  main.focus({ preventScroll: true });
}
