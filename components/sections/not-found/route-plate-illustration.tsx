import { cn } from "@/lib/utils";

type RoutePlateIllustrationProps = {
  /** Texto de la franja azul ("REPÚBLICA ARGENTINA"). */
  readonly country: string;
  /** Lo que dice la patente ("AB 404 NF"). */
  readonly number: string;
  /** Nombre accesible del dibujo entero (`role="img"`). */
  readonly label: string;
  readonly className?: string;
};

/**
 * Ruta punteada del GPS: sale de abajo de la patente, hace una S y termina al
 * pie del cartel. La misma `d` para el trazo y para la máscara que lo dibuja.
 */
const ROUTE_D = "M236 192 C236 246 100 226 94 286 C88 346 206 380 296 388 L350 392";

/**
 * Gráfico del 404: una patente Mercosur argentina que dice "AB 404 NF",
 * ladeada, y una ruta punteada en verde de marca que termina en un cartel de
 * "calle sin salida" (azul, tallo blanco, barra roja).
 *
 * Server Component, SVG inline, cero JS. Todo color sale de tokens de
 * `@theme` (`signal-blue`, `flag-*`, `danger`, `brand`…) vía clases `fill-*`
 * y `stroke-*`. El texto de la patente va en Outfit (`font-display`): no se
 * suma una tercera tipografía por un chiste, y `textLength` lo estira al ancho
 * exacto de la placa con cualquier fuente.
 *
 * Movimiento (solo con `motion-safe:`): la ruta se dibuja una vez con una
 * máscara (`pathLength="1"`, de `stroke-dashoffset` 1 a 0) y después el
 * cartel se planta con un rebote (sin opacidad: se ve siempre). Sin
 * animación, se ve el estado final: el dibujo
 * nunca depende del movimiento. Ver los keyframes al final de `globals.css`.
 *
 * Accesible como una sola imagen (`role="img"` + `aria-label`): el lector de
 * pantalla anuncia "error 404" sin leer letra por letra la patente. El `<h1>`
 * de la página es el mensaje, no la patente.
 */
export function RoutePlateIllustration({
  country,
  number,
  label,
  className,
}: RoutePlateIllustrationProps) {
  return (
    <svg
      viewBox="0 0 480 420"
      role="img"
      aria-label={label}
      className={cn("h-auto w-full", className)}
    >
      <defs>
        <clipPath id="nf-plate-clip">
          <rect width="420" height="136" rx="12" />
        </clipPath>
        {/* Sombra "objeto" de DESIGN.md: desplazada hacia abajo y difusa, en `ink`. */}
        <filter id="nf-plate-shadow" x="-20%" y="-30%" width="140%" height="190%">
          {/* `var()` no vale en un atributo de presentación: va por `style`. */}
          <feDropShadow
            dx="0"
            dy="16"
            stdDeviation="14"
            floodOpacity="0.22"
            style={{ floodColor: "var(--color-ink)" }}
          />
        </filter>
        <mask id="nf-route-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="420">
          <path
            d={ROUTE_D}
            pathLength={1}
            fill="none"
            stroke="white"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray="1"
            strokeDashoffset="0"
            className="motion-safe:animate-route-draw"
          />
        </mask>
      </defs>

      {/* Calles del mapa, muy suaves: dan el "estás en un plano" sin competir. */}
      <g className="stroke-brand-50" strokeWidth="22" strokeLinecap="round" fill="none">
        <path d="M24 300 H456" />
        <path d="M166 210 V404" />
      </g>

      {/* Ruta del GPS: puntos redondos (dash casi cero + `round`). */}
      <path
        d={ROUTE_D}
        mask="url(#nf-route-mask)"
        fill="none"
        className="stroke-brand"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray="0.1 17"
      />

      {/* Punto de partida: "estás acá". */}
      <circle cx="236" cy="192" r="16" className="fill-brand" fillOpacity="0.18" />
      <circle cx="236" cy="192" r="8" className="fill-brand" />

      {/* Cartel "calle sin salida". El grupo rebota desde la base del poste. */}
      <g className="origin-bottom transform-fill motion-safe:animate-sign-drop">
        <ellipse cx="392" cy="400" rx="30" ry="5" className="fill-ink" fillOpacity="0.12" />
        <rect x="387" y="300" width="10" height="100" rx="3" className="fill-control-line-strong" />
        <rect x="346" y="214" width="92" height="92" rx="10" className="fill-signal-blue" />
        <rect
          x="353"
          y="221"
          width="78"
          height="78"
          rx="6"
          fill="none"
          className="stroke-white"
          strokeWidth="3"
        />
        <rect x="385" y="252" width="14" height="38" rx="2" className="fill-white" />
        <rect x="366" y="236" width="52" height="16" rx="2" className="fill-danger" />
      </g>

      {/* Patente Mercosur, ladeada como si se hubiera aflojado un tornillo. */}
      <g transform="translate(30 24) rotate(-4 210 68)" filter="url(#nf-plate-shadow)">
        <g clipPath="url(#nf-plate-clip)">
          <rect width="420" height="136" className="fill-white" />
          <rect width="420" height="32" className="fill-signal-blue" />
        </g>
        <rect
          x="1.5"
          y="1.5"
          width="417"
          height="133"
          rx="11"
          fill="none"
          className="stroke-fg"
          strokeWidth="3"
        />

        {/* Cruz del Sur del logo Mercosur, a la izquierda de la franja. */}
        <g className="fill-white">
          <circle cx="20" cy="10" r="2" />
          <circle cx="29" cy="16" r="2.4" />
          <circle cx="17" cy="22" r="1.8" />
          <circle cx="25" cy="26" r="1.6" />
        </g>

        <text
          x="210"
          y="22"
          textAnchor="middle"
          className="fill-white font-display"
          fontSize="15"
          fontWeight="600"
          letterSpacing="3"
        >
          {country}
        </text>

        {/* Banderita argentina, a la derecha de la franja. */}
        <rect x="376" y="7" width="30" height="18" rx="1.5" className="fill-flag-celeste" />
        <rect x="376" y="13" width="30" height="6" className="fill-white" />
        <circle cx="391" cy="16" r="2.3" className="fill-flag-sun" />

        <text
          x="210"
          y="111"
          textAnchor="middle"
          textLength="364"
          lengthAdjust="spacingAndGlyphs"
          className="fill-fg font-display"
          fontSize="74"
          fontWeight="700"
        >
          {number}
        </text>
      </g>
    </svg>
  );
}
